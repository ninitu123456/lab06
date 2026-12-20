import type { Page } from '@playwright/test';
import { axeViolations, expect, mockApi, PETITION, test } from './fixtures';

const consentDialog = (page: Page) => page.getByRole('dialog', { name: 'Trợ lý AI muốn ký petition thay bạn' });
const output = (page: Page) => page.locator('figure', { hasText: 'Kết quả trả về cho agent' }).locator('pre');

async function runInPlayground(page: Page, toolName: string, input: unknown) {
  await page.getByLabel('Tool', { exact: true }).selectOption(toolName);
  await page.getByLabel('Input (JSON)').fill(JSON.stringify(input));
  await page.getByRole('button', { name: 'Chạy tool' }).click();
}

test.describe('WebMCP consent gate (playground = simulated agent)', () => {
  test('read tools answer without asking', async ({ page }) => {
    await mockApi(page);
    await page.goto('/agent');
    await runInPlayground(page, 'get_man_dan_crisis', {});
    await expect(output(page)).toContainText('"currentLosingStreak": 5');
    await expect(consentDialog(page)).toBeHidden();
  });

  test('Escape declines: the sign API is never called', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/agent');
    await runInPlayground(page, 'sign_petition', { petitionId: PETITION._id });

    const dialog = consentDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(PETITION.title);
    await expect(dialog.getByRole('button', { name: 'Từ chối' })).toBeFocused(); // mặc định an toàn
    expect(await axeViolations(page)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(output(page)).toContainText('USER_DECLINED');
    expect(api.signCalls).toBe(0);
  });

  test('a scripted click cannot approve; only a real user click signs', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/agent');
    await runInPlayground(page, 'sign_petition', { petitionId: PETITION._id });
    const dialog = consentDialog(page);
    await expect(dialog).toBeVisible();

    // Script trong trang (agent độc hại) bấm hộ -> event.isTrusted = false -> bị bỏ qua.
    await page.evaluate(() => {
      const approve = document.querySelector<HTMLButtonElement>('.consent-dialog .button:not(.button--ghost)');
      approve?.click();
    });
    await expect(dialog).toBeVisible();
    expect(api.signCalls).toBe(0);

    // Người dùng thật bấm (Playwright tạo input event thật) -> ký.
    await dialog.getByRole('button', { name: 'Đồng ý ký' }).click();
    await expect(dialog).toBeHidden();
    await expect(output(page)).toContainText('"signed": true');
    expect(api.signCalls).toBe(1);
  });
});

test.describe('WebMCP registration (browser agent stub)', () => {
  test('registers 5 tools on document.modelContext; the agent path still needs consent', async ({ page }) => {
    // Giả lập trình duyệt hỗ trợ WebMCP: ghi lại mọi tool trang đăng ký.
    await page.addInitScript(() => {
      const tools: Record<string, { annotations?: Record<string, boolean>; execute: (input: unknown, client?: unknown) => Promise<unknown> }> = {};
      Object.defineProperty(window, '__webmcpTools', { value: tools });
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: {
          registerTool(tool: { name: string; annotations?: Record<string, boolean>; execute: (input: unknown) => Promise<unknown> }) {
            tools[tool.name] = tool;
          },
        },
      });
    });
    const api = await mockApi(page);
    await page.goto('/agent');
    await expect(page.getByText('Trình duyệt hỗ trợ WebMCP')).toBeVisible();

    const registered = await page.evaluate(() => {
      const tools = (window as unknown as { __webmcpTools: Record<string, { annotations?: Record<string, boolean> }> }).__webmcpTools;
      return Object.fromEntries(Object.entries(tools).map(([name, tool]) => [name, tool.annotations ?? {}]));
    });
    expect(Object.keys(registered).sort()).toEqual([
      'get_man_dan_crisis',
      'list_dossiers',
      'list_petitions',
      'navigate_to',
      'sign_petition',
    ]);
    expect(registered['sign_petition']).toEqual({ consequentialHint: true });

    // Agent gọi qua WebMCP, truyền requestUserInteraction như spec -> dialog vẫn hiện, chờ người dùng.
    const pendingResult = page.evaluate((petitionId) => {
      const tools = (window as unknown as {
        __webmcpTools: Record<string, { execute: (input: unknown, client?: unknown) => Promise<unknown> }>;
      }).__webmcpTools;
      const client = { requestUserInteraction: <T,>(callback: () => Promise<T>) => callback() };
      return tools['sign_petition']?.execute({ petitionId }, client);
    }, PETITION._id);

    await consentDialog(page).getByRole('button', { name: 'Đồng ý ký' }).click();
    expect(await pendingResult).toMatchObject({ ok: true, data: { signed: true } });
    expect(api.signCalls).toBe(1);
  });
});
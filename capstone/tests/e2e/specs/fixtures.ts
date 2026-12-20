import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Gom lỗi/cảnh báo console + lỗi JS chưa bắt để khẳng định "console sạch". */
export const test = base.extend<{ consoleProblems: string[] }>({
  consoleProblems: async ({ page }, provide) => {
    const problems: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`${msg.type()}: ${msg.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    await provide(problems);
  },
});

export { expect };

export async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return result.violations.map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`);
}

// ===== Dữ liệu mẫu (khớp contract Zod của web) =====
export const E2E_USER_ID = 'e2e-user';
const ISO = '2026-12-18T09:00:00.000Z';

export const OWN_DOSSIER = {
  _id: `${'d'.repeat(23)}1`,
  title: 'Hồ sơ trận chung kết S3T',
  summary: 'Video góc máy số 2 và log telemetry của trận chung kết.',
  status: 'open',
  evidence: [{ id: 'ev-1', label: 'Biên bản trọng tài' }],
  authorUid: E2E_USER_ID,
  createdAt: ISO,
  updatedAt: ISO,
} as const;

export const OTHER_DOSSIER = {
  ...OWN_DOSSIER,
  _id: `${'d'.repeat(23)}2`,
  title: 'Nhật ký telemetry vòng bảng',
  summary: 'Log FPS và độ giật của 5 trận vòng bảng.',
  status: 'verified',
  authorUid: 'someone-else',
} as const;

export const ARCHIVED_DOSSIER = {
  ...OWN_DOSSIER,
  _id: `${'d'.repeat(23)}3`,
  title: 'Đơn khiếu nại đã đóng',
  summary: 'Đã được ban tổ chức trả lời.',
  status: 'archived',
  authorUid: 'someone-else',
} as const;

export const DOSSIERS = [OWN_DOSSIER, OTHER_DOSSIER, ARCHIVED_DOSSIER];

export const PETITION = {
  _id: `${'a'.repeat(23)}1`,
  title: 'Công khai toàn bộ bằng chứng trận chung kết',
  description: 'Dữ liệu mẫu cho E2E.',
  signatureCount: 10,
  goal: 1000,
};

export interface MockApi {
  signCalls: number;
  signed: Set<string>;
}

/**
 * Mock API có TRẠNG THÁI (giống server thật): ký lần 2 -> 409, thiếu Bearer -> 401.
 * CI không cần MongoDB/Firebase/Pusher.
 */
export async function mockApi(page: Page): Promise<MockApi> {
  const state: MockApi = { signCalls: 0, signed: new Set<string>() };
  const petitions = [{ ...PETITION }];

  await page.route('**/api/v2/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (method === 'GET' && pathname === '/api/v2/dossiers') return json(200, DOSSIERS);

    const dossier = /^\/api\/v2\/dossiers\/([^/]+)$/.exec(pathname);
    if (method === 'GET' && dossier) {
      const found = DOSSIERS.find((item) => item._id === dossier[1]);
      return found ? json(200, found) : json(404, { error: 'Dossier not found' });
    }

    if (method === 'GET' && pathname === '/api/v2/petitions') return json(200, petitions);

    const signature = /^\/api\/v2\/petitions\/([^/]+)\/signatures(\/me)?$/.exec(pathname);
    if (signature) {
      const id = signature[1] ?? '';
      if (!request.headers()['authorization']?.startsWith('Bearer ')) return json(401, { error: 'Missing Bearer token' });
      if (signature[2]) return json(200, { signed: state.signed.has(id) });
      if (method === 'POST') {
        const petition = petitions.find((item) => item._id === id);
        if (!petition) return json(404, { error: 'Petition not found' });
        if (state.signed.has(id)) return json(409, { error: 'You have already signed this petition' });
        state.signed.add(id);
        state.signCalls += 1;
        petition.signatureCount += 1;
        return json(201, petition);
      }
    }

    if (method === 'GET' && pathname === '/api/v2/reels') return json(200, []);

    return json(404, { error: `Not Found (e2e mock): ${method} ${pathname}` });
  });

  return state;
}
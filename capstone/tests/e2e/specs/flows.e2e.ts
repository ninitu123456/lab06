import { expect, mockApi, OTHER_DOSSIER, OWN_DOSSIER, PETITION, test } from './fixtures';

test.describe('dossiers (Track A)', () => {
  test('filters are accent-insensitive, combinable and resettable', async ({ page }) => {
    await mockApi(page);
    await page.goto('/dossiers');
    const counter = page.getByText(/Hiển thị \d+\/\d+ hồ sơ/);
    await expect(counter).toHaveText('Hiển thị 3/3 hồ sơ');

    await page.getByLabel('Tìm kiếm').fill('chung ket');
    await expect(counter).toHaveText('Hiển thị 1/3 hồ sơ');
    await expect(page.getByRole('link', { name: OWN_DOSSIER.title })).toBeVisible();

    await page.getByRole('button', { name: 'Xoá bộ lọc' }).click();
    await page.getByLabel('Trạng thái').selectOption('verified');
    await expect(counter).toHaveText('Hiển thị 1/3 hồ sơ');
    await expect(page.getByRole('link', { name: OTHER_DOSSIER.title })).toBeVisible();
  });

  test('only the author sees the edit form', async ({ page }) => {
    await mockApi(page);
    await page.goto(`/dossier/${OWN_DOSSIER._id}`);
    await expect(page.getByRole('heading', { level: 1, name: OWN_DOSSIER.title })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chỉnh sửa hồ sơ' })).toBeVisible();
    await expect(page.getByLabel('Tiêu đề')).toHaveValue(OWN_DOSSIER.title);

    await page.goto(`/dossier/${OTHER_DOSSIER._id}`);
    await expect(page.getByRole('heading', { level: 1, name: OTHER_DOSSIER.title })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chỉnh sửa hồ sơ' })).toHaveCount(0);
  });

  test('form validation keeps the user on the field with an inline error', async ({ page }) => {
    await mockApi(page);
    await page.goto(`/dossier/${OWN_DOSSIER._id}`);
    const title = page.getByLabel('Tiêu đề');
    await title.fill('ab');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(title).toBeFocused();
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Tiêu đề cần từ 3 đến 140 ký tự')).toBeVisible();
  });

  test('an unknown dossier shows a friendly 404 with a retry button', async ({ page }) => {
    await mockApi(page);
    await page.goto(`/dossier/${'f'.repeat(24)}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Không mở được hồ sơ' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Hồ sơ không tồn tại hoặc đã bị xoá');
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  });
});

test.describe('petition', () => {
  test('signing updates the count at once and stays locked after a reload', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/petition');
    const card = page.getByRole('article', { name: PETITION.title });
    await expect(card).toContainText('10 / 1.000 chữ ký');

    await card.getByRole('button', { name: 'Ký tên ủng hộ' }).click();
    await expect(card.getByRole('button', { name: 'Bạn đã ký ✓' })).toBeVisible();
    await expect(card).toContainText('11 / 1.000 chữ ký');
    expect(api.signCalls).toBe(1);

    await page.reload();
    await expect(page.getByRole('article', { name: PETITION.title }).getByRole('button', { name: 'Bạn đã ký ✓' })).toBeVisible();
    expect(api.signCalls).toBe(1);
  });
});

test.describe('Man Dan FC tracker (Track B)', () => {
  test('shows the losing streak and marks the club in the standings', async ({ page }) => {
    await mockApi(page);
    await page.goto('/tracker');
    await expect(page.getByRole('region', { name: 'Chuỗi thua hiện tại của Man Dan FC' })).toContainText(
      '5 trận thua liên tiếp',
    );
    const current = page.locator('tr[aria-current="true"]');
    await expect(current).toHaveCount(1);
    await expect(current).toContainText('Man Dan FC');
    await expect(current).toContainText('Áp chót');
  });
});

test('llms.txt describes the site for AI agents', async ({ request }) => {
  const response = await request.get('/llms.txt');
  expect(response.ok()).toBe(true);
  const text = await response.text();
  expect(text).toContain('# S3T Pulse');
  expect(text).toContain('## WebMCP tools');
});
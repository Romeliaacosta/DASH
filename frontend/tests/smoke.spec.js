import { test, expect } from '@playwright/test';

test.setTimeout(60000);

test('smoke test: user can submit a request', async ({ page }) => {
  await page.goto('http://localhost:5173');

  await page.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  await page.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');

  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(
    page.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });

  await page.goto('http://localhost:5173/new-request');

  await expect(page.getByRole('heading', { name: /new request/i })).toBeVisible();

  await page.getByText('Select a request type').click({ force: true });

  await page.getByText(/Reimbursement\s*[–-]\s*Travel/i).click();

  await expect(page.getByText(/reimbursement\s*[–-]\s*travel form/i)).toBeVisible({
    timeout: 15000,
  });

  await page.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);

  await page
    .locator('input[placeholder*="Flight"]')
    .fill('Smoke test reimbursement request');

  await page.locator('input[placeholder*="500"]').fill('100');

  await page.getByRole('button', { name: /submit/i }).click();

await expect(page.getByRole('heading', { name: /new request/i })).toBeVisible();
});
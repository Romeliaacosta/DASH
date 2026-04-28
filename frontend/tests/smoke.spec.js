import { test, expect } from '@playwright/test';

test.setTimeout(60000);
test.skip('smoke test: user can submit a request', async ({ page }) => {
  await page.goto('http://localhost:5173');

  await page.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  await page.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');

  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(
    page.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });

await page.goto('http://localhost:5173/new-request');

await page.getByText(/select a request type/i).click();
await page.getByText(/reimbursement.*travel/i).click();

await expect(page.getByText(/reimbursement.*travel form/i)).toBeVisible();

await page.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);
await page.locator('input[placeholder*="Flight"]').fill('Smoke test reimbursement request');
await page.locator('input[placeholder*="500"]').fill('100');

await page.getByRole('button', { name: /submit/i }).click();

// Use partial placeholder matching
await page.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);

await page
  .locator('input[placeholder*="Flight"]')
  .fill('Smoke test reimbursement request');

await page
  .locator('input[placeholder*="500"]')
  .fill('100');

await page.getByRole('button', { name: /submit/i }).click();

  await expect(
    page.getByText(/submitted|created|success/i)
  ).toBeVisible({ timeout: 15000 });
});
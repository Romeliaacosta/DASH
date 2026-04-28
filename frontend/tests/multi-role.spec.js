import { test, expect } from '@playwright/test';

test.setTimeout(90000);

async function login(page, email, password) {
  await page.goto('http://localhost:5173');

  await page.getByRole('textbox', { name: /\* email/i }).fill(email);
  await page.getByRole('textbox', { name: /\* password/i }).fill(password);

  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(
    page.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });
}

test('faculty submits a request and admin can access requests', async ({ browser }) => {
  const facultyContext = await browser.newContext();
  const adminContext = await browser.newContext();

  const facultyPage = await facultyContext.newPage();
  const adminPage = await adminContext.newPage();

  await login(facultyPage, 'mmoran7@utep.edu', '123LetMeIn!');

  await facultyPage.goto('http://localhost:5173/new-request');

  await facultyPage.getByText('Select a request type').click({ force: true });
  await facultyPage.getByText(/Reimbursement\s*[–-]\s*Travel/i).click();

  await expect(
    facultyPage.getByText(/reimbursement\s*[–-]\s*travel form/i)
  ).toBeVisible({ timeout: 15000 });

  await facultyPage.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);
  await facultyPage.locator('input[placeholder*="Flight"]').fill('Multi-role approval test request');
  await facultyPage.locator('input[placeholder*="500"]').fill('100');

  await facultyPage.getByRole('button', { name: /submit/i }).click();

  await login(adminPage, 'mmoran7@utep.edu', '123LetMeIn!');

  await adminPage.goto('http://localhost:5173/requests');

  await expect(adminPage.locator('body')).toContainText(/request|status|pending|approved/i, {
    timeout: 15000,
  });

  await facultyContext.close();
  await adminContext.close();
});
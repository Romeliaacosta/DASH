import { test, expect } from '@playwright/test';

test.setTimeout(120000);

async function login(page, email, password) {
  await page.goto('http://localhost:5173');

  await page.getByRole('textbox', { name: /\* email/i }).fill(email);
  await page.getByRole('textbox', { name: /\* password/i }).fill(password);

  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(
    page.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });
}

test.skip('faculty submits a request and admin approves it', async ({ browser }) => {
  const facultyContext = await browser.newContext();
  const adminContext = await browser.newContext();

  const facultyPage = await facultyContext.newPage();
  const adminPage = await adminContext.newPage();

  const requestTitle = `TA-${Date.now()}`;

  await login(facultyPage, 'abaquier1@miners.utep.edu', '123LetMeIn!');

await facultyPage.goto('http://localhost:5173/new-request');

await facultyPage.getByText(/select a request type/i).click();
await facultyPage.getByText(/reimbursement.*travel/i).click();

await expect(facultyPage.getByText(/reimbursement.*travel form/i)).toBeVisible();

await facultyPage.locator('input[placeholder*="TA"]').fill(requestTitle);
await facultyPage.locator('input[placeholder*="Flight"]').fill('Request created for multi-role test');
await facultyPage.locator('input[placeholder*="500"]').fill('100');

await facultyPage.getByRole('button', { name: /submit/i }).click();

await facultyPage.locator('input[placeholder*="TA"]').fill(requestTitle);

await facultyPage
  .locator('input[placeholder*="Flight"]')
  .fill('Request created for multi-role test');

await facultyPage
  .locator('input[placeholder*="500"]')
  .fill('100');

await facultyPage.getByRole('button', { name: /submit/i }).click();

  await expect(
    facultyPage.getByText(/submitted|created|success/i)
  ).toBeVisible({ timeout: 15000 });

  await login(adminPage, 'mmoran7@utep.edu', '123LetMeIn!');

  await adminPage.goto('http://localhost:5173/requests');

  await expect(adminPage.getByText(requestTitle)).toBeVisible({
    timeout: 15000,
  });

  await adminPage.getByText(requestTitle).click();

  await adminPage.getByRole('button', { name: /approve/i }).click();

  await expect(adminPage.getByText(/approved/i)).toBeVisible({
    timeout: 15000,
  });

  await facultyPage.goto('http://localhost:5173/requests');

  await expect(facultyPage.getByText(requestTitle)).toBeVisible({
    timeout: 15000,
  });

  await expect(facultyPage.getByText(/approved/i)).toBeVisible({
    timeout: 15000,
  });

  await facultyContext.close();
  await adminContext.close();
});
import { test, expect } from '@playwright/test';

test.setTimeout(90000);

test('faculty and admin can access their request workflows', async ({ browser }) => {
  const facultyContext = await browser.newContext();
  const adminContext = await browser.newContext();

  const facultyPage = await facultyContext.newPage();
  const adminPage = await adminContext.newPage();

  // Faculty login
  await facultyPage.goto('http://localhost:5173');

  await facultyPage.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  await facultyPage.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');
  await facultyPage.getByRole('button', { name: /sign in/i }).click();

  await expect(
    facultyPage.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });

  // Faculty can access New Request page
  await facultyPage.goto('http://localhost:5173/new-request');

  await expect(
    facultyPage.getByRole('heading', { name: /new request/i })
  ).toBeVisible();

  await expect(
    facultyPage.getByText(/select a request type/i)
  ).toBeVisible();

  // Admin login
  await adminPage.goto('http://localhost:5173');

  await adminPage.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  await adminPage.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');
  await adminPage.getByRole('button', { name: /sign in/i }).click();

  await expect(
    adminPage.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });

  // Admin can access Requests page
  await adminPage.goto('http://localhost:5173/requests');

 await expect(
  adminPage.getByRole('heading', { name: /requests/i })
).toBeVisible({
  timeout: 15000,
});

  await facultyContext.close();
  await adminContext.close();
});
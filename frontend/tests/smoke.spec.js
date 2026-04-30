import { test, expect } from '@playwright/test';

test.setTimeout(60000);

test('smoke test: user can log in and access new request page', async ({ page }) => {
  await page.goto('http://localhost:5173');

  await page.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  await page.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');

  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(
    page.getByRole('textbox', { name: /\* email/i })
  ).not.toBeVisible({ timeout: 15000 });

  await page.goto('http://localhost:5173/new-request');

  await expect(page.getByRole('heading', { name: /new request/i })).toBeVisible();

  await expect(page.getByText(/select a request type/i)).toBeVisible();
});
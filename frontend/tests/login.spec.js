import { test, expect } from '@playwright/test';

test('user can log in', async ({ page }) => {
  await page.goto('http://localhost:5173');

  // Fill login form
  await page.getByLabel(/email/i).fill('mmoran7@utep.edu');
  await page.getByLabel(/password/i).fill('123LetMeIn!');

  // Click login
  await page.getByRole('button', { name: /log in|login|sign in/i }).click();

  // Wait a bit for auth + UI update
  await page.waitForTimeout(3000);

  await expect(page.getByLabel(/email/i)).not.toBeVisible();

  await expect(
    page.locator('body')
  ).toContainText(/request|dashboard|inventory|logout/i);
});
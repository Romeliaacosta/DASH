# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.js >> smoke test: user can submit a request
- Location: tests/smoke.spec.js:5:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.click: Test timeout of 60000ms exceeded.
Call log:
  - waiting for getByText(/select a request type/i)
    - locator resolved to <div class="ant-select-placeholder">Select a request type</div>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <input readonly value="" id="_r_c_" type="search" role="combobox" autocomplete="off" aria-expanded="false" aria-haspopup="listbox" class="ant-select-input" aria-autocomplete="list"/> intercepts pointer events
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <input readonly value="" id="_r_c_" type="search" role="combobox" autocomplete="off" aria-expanded="false" aria-haspopup="listbox" class="ant-select-input" aria-autocomplete="list"/> intercepts pointer events
    - retrying click action
      - waiting 100ms
    109 × waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <input readonly value="" id="_r_c_" type="search" role="combobox" autocomplete="off" aria-expanded="false" aria-haspopup="listbox" class="ant-select-input" aria-autocomplete="list"/> intercepts pointer events
      - retrying click action
        - waiting 500ms

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - complementary [ref=e4]:
    - generic [ref=e5]:
      - img "DASH Logo" [ref=e7]
      - menu [ref=e8]:
        - menuitem "home Dashboard" [ref=e9] [cursor=pointer]:
          - img "home" [ref=e10]:
            - img [ref=e11]
          - link "Dashboard" [ref=e14]:
            - /url: /dashboard
        - menuitem "book Requests" [ref=e15] [cursor=pointer]:
          - img "book" [ref=e16]:
            - img [ref=e17]
          - link "Requests" [ref=e20]:
            - /url: /requests
        - menuitem "dollar Financial" [ref=e21] [cursor=pointer]:
          - img "dollar" [ref=e22]:
            - img [ref=e23]
          - generic [ref=e25]: Financial
        - menuitem "paper-clip Administrative" [ref=e26] [cursor=pointer]:
          - img "paper-clip" [ref=e27]:
            - img [ref=e28]
          - generic [ref=e30]: Administrative
        - menuitem "team Management" [ref=e31] [cursor=pointer]:
          - img "team" [ref=e32]:
            - img [ref=e33]
          - generic [ref=e35]: Management
  - generic [ref=e36]:
    - banner [ref=e37]:
      - button "menu-fold" [ref=e38] [cursor=pointer]:
        - img "menu-fold" [ref=e40]:
          - img [ref=e41]
      - generic [ref=e43]:
        - switch "moon sun" [checked] [ref=e45] [cursor=pointer]:
          - generic [ref=e47]:
            - generic:
              - img "moon":
                - img
            - generic:
              - img "sun":
                - img
        - button "Ask D T" [ref=e49] [cursor=pointer]:
          - img [ref=e50]
          - generic [ref=e60]:
            - generic [ref=e61]: Ask D
            - generic [ref=e63]: T
        - generic [ref=e65]:
          - img "bell" [ref=e66] [cursor=pointer]:
            - img [ref=e67]
          - superscript [ref=e69]:
            - generic [ref=e70]:
              - generic [ref=e71]: "5"
              - generic [ref=e72]: "5"
        - generic [ref=e74] [cursor=pointer]:
          - generic [ref=e77]: MM
          - generic [ref=e79]:
            - generic [ref=e80]: Margot Moran
            - text: Administrator
    - main [ref=e81]:
      - generic [ref=e85]:
        - generic [ref=e87]:
          - heading "New Request" [level=2] [ref=e88]
          - text: Please select the type of request you want to submit
        - generic [ref=e90]:
          - strong [ref=e92]: Request Type
          - generic [ref=e93] [cursor=pointer]:
            - generic [ref=e94]:
              - generic: Select a request type
              - combobox [ref=e95]
            - img "down" [ref=e97]:
              - img [ref=e98]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.setTimeout(60000);
  4  | 
  5  | test('smoke test: user can submit a request', async ({ page }) => {
  6  |   await page.goto('http://localhost:5173');
  7  | 
  8  |   await page.getByRole('textbox', { name: /\* email/i }).fill('mmoran7@utep.edu');
  9  |   await page.getByRole('textbox', { name: /\* password/i }).fill('123LetMeIn!');
  10 | 
  11 |   await page.getByRole('button', { name: /sign in/i }).click();
  12 | 
  13 |   await expect(
  14 |     page.getByRole('textbox', { name: /\* email/i })
  15 |   ).not.toBeVisible({ timeout: 15000 });
  16 | 
  17 | await page.goto('http://localhost:5173/new-request');
  18 | 
> 19 | await page.getByText(/select a request type/i).click();
     |                                                ^ Error: locator.click: Test timeout of 60000ms exceeded.
  20 | await page.getByText(/reimbursement.*travel/i).click();
  21 | 
  22 | await expect(page.getByText(/reimbursement.*travel form/i)).toBeVisible();
  23 | 
  24 | await page.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);
  25 | await page.locator('input[placeholder*="Flight"]').fill('Smoke test reimbursement request');
  26 | await page.locator('input[placeholder*="500"]').fill('100');
  27 | 
  28 | await page.getByRole('button', { name: /submit/i }).click();
  29 | 
  30 | // Use partial placeholder matching
  31 | await page.locator('input[placeholder*="TA"]').fill(`TA-${Date.now()}`);
  32 | 
  33 | await page
  34 |   .locator('input[placeholder*="Flight"]')
  35 |   .fill('Smoke test reimbursement request');
  36 | 
  37 | await page
  38 |   .locator('input[placeholder*="500"]')
  39 |   .fill('100');
  40 | 
  41 | await page.getByRole('button', { name: /submit/i }).click();
  42 | 
  43 |   await expect(
  44 |     page.getByText(/submitted|created|success/i)
  45 |   ).toBeVisible({ timeout: 15000 });
  46 | });
```
# E2E Tests

These tests use Playwright to verify the main user workflows in the frontend.

## Smoke Test

The smoke test checks that a user can log in and submit a request successfully. It verifies the result of the submission instead of only checking that the page loaded.

## Multi-Role Test

The multi-role test checks that a faculty user can submit a request and that an admin user can review and approve it.

## File Upload Test

The file upload test verifies that a supporting document can be attached during request creation.

## Run Tests

Install dependencies:

```bash
npm install
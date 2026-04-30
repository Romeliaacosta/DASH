# E2E Tests

These tests use Playwright to cover core user flows in the frontend.

## Login Test

`login.spec.js` verifies that a user can log in and reach the authenticated UI.

## Smoke Test

`smoke.spec.js` verifies that a logged-in user can navigate to the New Request page and see the request type selector.

## Multi-Role Test

`multi-role.spec.js` opens two browser contexts and verifies that each can log in and reach their respective workflow page (`/new-request` and `/requests`).

## Known Gaps

The following are not yet covered and are tracked for follow-up:
- Form submission verification (assert the request was created)
- File upload coverage
- Approval workflow (admin acts on a submitted request)
- True multi-role interaction (separate faculty and admin accounts, status change visible across contexts)

## Running the Tests

Install dependencies and Playwright browsers:

```bash
npm install
npx playwright install
```

Start the frontend dev server in a separate terminal (the tests hit `http://localhost:5173`):

```bash
npm run dev
```

Then run the suite:

```bash
npm run test:e2e
```

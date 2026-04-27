# Scaling DASH to other departments

> How the Departmental Admin System Hub could grow beyond CS.

---

## Table of contents

1. [Current architecture overview](#current-architecture-overview)
2. [Why the architecture makes this possible](#why-the-architecture-makes-this-possible)
3. [Adding a new request type](#adding-a-new-request-type)
4. [Adding a new role](#adding-a-new-role)
5. [Expanding to another department](#expanding-to-another-department)
6. [What would need to change at scale](#what-would-need-to-change-at-scale)

---

## Current architecture overview

DASH is a two-tier web app. The frontend and backend are fully separated and talk over a REST API.

```
┌─────────────────────────────────────────────────────────┐
│                     Frontend (React + Vite)              │
│  Firebase Hosting · Ant Design · Role-based routing      │
│  Config-driven forms · Firebase Auth (client SDK)        │
└────────────────────────┬────────────────────────────────┘
                         │ REST API (Bearer token auth)
┌────────────────────────▼────────────────────────────────┐
│                   Backend (FastAPI on Cloud Run)          │
│  Stateless Python API · Firebase Admin SDK                │
│  Status transition engine · Activity logging              │
│  AI services (Gemini for doc extraction, summaries)       │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│                    Firebase Services                      │
│  Firestore (database) · Storage (file uploads)           │
│  Authentication (email/password + custom claims)         │
└─────────────────────────────────────────────────────────┘
```

**Technology choices and why we picked them:**

| Layer | Technology | Reason |
|-------|-----------|--------|
| Frontend | React + Vite | Fast dev cycles, huge ecosystem, components are reusable |
| UI library | Ant Design + ConfigProvider | Gives us consistent theming without writing custom CSS for every component |
| Backend | FastAPI (Python) | Async, auto-generated Swagger docs at `/docs`, Pydantic for type safety |
| Database | Firestore | Schema-flexible, real-time capable, scales without us managing infrastructure |
| File storage | Firebase Storage | Built-in access control, integrates directly with Firebase Auth |
| Auth | Firebase Authentication | Handles tokens, sessions, password resets without us building any of that |
| Hosting | Firebase Hosting (frontend), Cloud Run (backend) | Both scale to zero when idle and handle spikes on their own |

---

## Why the architecture makes this possible

A few early choices ended up making the system fairly extensible, even though that was not always the primary goal at the time.

### Config-driven forms

Request forms are not hardcoded in the frontend. They live in a Python dictionary in `backend/app/config/form_configs.py` and get served through the `/api/form-configs` endpoint. The frontend's `DynamicForm` component fetches that config and renders whatever fields it finds. Adding a new form means writing a config entry. You do not touch the form renderer.

Supported field types: `text`, `email`, `number`, `textarea`, `date`, `radio`, `checkbox`, `select`, `file-upload`, `account-select`, and `sub-account-select`. If you need a new field type, add the rendering logic once in `DynamicForm.jsx` and every form can use it.

### Centralized role configuration

`frontend/src/config/roleConfig.js` controls what each role sees and does on the frontend:

- Which routes a role can access
- Which sidebar menu items show up
- Which dashboard widgets load

The backend enforces its own role checks separately through `get_current_user()` and the `STATUS_ROLE_PERMISSIONS` dictionary in `backend/app/models/requests.py`. So the frontend hides things users should not see, and the backend rejects anything that gets through anyway.

### Stateless backend

The FastAPI backend holds no session state. Every request carries a Firebase ID token, and the backend validates it fresh each time. You can run multiple instances behind a load balancer (Cloud Run does this automatically) without worrying about sticky sessions or shared memory.

### Modular router structure

Each feature area gets its own router file under `backend/app/routers/`. Routers register in `main.py` with one `include_router()` call. Adding a new feature means one new file and one new line in `main.py`.

### Sequential ID generation

Request IDs look like `TA-001`, `PO-012`, etc. The prefix maps to the request type via `backend/app/models/RequestTypeIDMap.py`, and the number increments transactionally from a Firestore counter. IDs stay readable and there are no collisions even with concurrent submissions.

### AI provider fallback chain

The AI features (DOT chatbot, document extraction, request summaries) do not depend on a single provider. The system in `backend/app/ai_providers.py` uses Gemini as the primary provider and falls back to OpenRouter (running Mistral) if Gemini is unavailable. The fallback is automatic: if Gemini returns a server error or quota issue, the code retries a few times and then switches to OpenRouter without the user noticing. Request summaries go through a separate path in `backend/app/services/request_summary.py`, which calls OpenRouter with Gemini 2.0 Flash. Both paths are best-effort, meaning if all providers fail the request still goes through, it just won't have a summary or AI-extracted fields. This makes it straightforward to swap in a different model or provider later without touching the rest of the app.

---

## Adding a new request type

Say another department needs a "Facility Reservation" form. These are the files you would touch.

### 1. Define the form fields (backend)

Add a new entry to `FORM_CONFIGS` in `backend/app/config/form_configs.py`:

```python
"facility_reservation": {
    "id": "facility_reservation",
    "label": "Facility Reservation",
    "fields": [
        {
            "name": "facility_name",
            "label": "Facility",
            "type": "select",
            "required": True,
            "options": [
                {"label": "Conference Room A", "value": "conf_a"},
                {"label": "Lecture Hall 101", "value": "lh_101"},
            ]
        },
        {
            "name": "reservation_date",
            "label": "Date",
            "type": "date",
            "required": True
        },
        {
            "name": "purpose",
            "label": "Purpose",
            "type": "textarea",
            "required": True,
            "placeholder": "Briefly describe the event or purpose"
        }
    ]
}
```

The frontend picks this up automatically from `/api/form-configs`. `DynamicForm.jsx` renders it with no changes needed.

### 2. Register the ID prefix

Add the mapping in `backend/app/models/RequestTypeIDMap.py`:

```python
REQUEST_TYPE_ID_MAP = {
    # ...existing types...
    "facility_reservation": "FR",
}
```

New submissions will get IDs like `FR-001`, `FR-002`, etc.

### 3. Handle custom backend logic (if needed)

Most request types work with the generic `requests.py` router, which already handles submission, status transitions, and comments. If the new type needs something special (like checking facility availability before approving), create a separate router:

```python
# backend/app/routers/facility_reservation.py
from fastapi import APIRouter

router = APIRouter(prefix="/api/facility-reservation", tags=["Facility Reservation"])

@router.post("/check-availability")
async def check_availability(facility: str, date: str):
    # custom logic here
    pass
```

Register it in `backend/app/main.py`:

```python
from app.routers import facility_reservation
app.include_router(facility_reservation.router)
```

### 4. Update the default assignee (if applicable)

In `backend/app/routers/requests.py`, `REQUEST_TYPE_ASSIGNEES` maps each request type to a default reviewer. Add an entry if the new type should route to a specific person:

```python
REQUEST_TYPE_ASSIGNEES = {
    # ...existing mappings...
    "facility_reservation": "uid_of_facilities_coordinator",
}
```

### Files touched

| File | Change |
|------|--------|
| `backend/app/config/form_configs.py` | Add field definitions |
| `backend/app/models/RequestTypeIDMap.py` | Add ID prefix |
| `backend/app/routers/requests.py` | Add default assignee (optional) |
| `backend/app/routers/facility_reservation.py` | New file, only if custom logic is needed |
| `backend/app/main.py` | Register new router (only if custom router added) |

No frontend changes needed for the basic case. Form selection, rendering, submission, and status tracking all go through existing generic code.

---

## Adding a new role

DASH has five roles right now: `superuser`, `admin`, `front_desk`, `faculty`, and `new_hire`. To add a sixth, say `department_chair`:

### 1. Define the role's frontend access

Edit `frontend/src/config/roleConfig.js`:

```javascript
department_chair: {
    routes: ["dashboard", "new-request", "requests", "accounts"],
    menuItems: ["accounts"],
    dashboard: ["stats", "recentRequests", "accountBalance"],
}
```

This controls which pages the role can visit, what the sidebar shows, and which dashboard widgets load. All in one place.

### 2. Update route guards

`App.jsx` has a `RoleRoute` component that reads from `roleConfig` via `getAllowedRoles()`. If you added the role to `roleConfig.js`, routes are guarded correctly without changes to `App.jsx`.

If the new role needs access to a route that currently has a hardcoded role list, update that route's `roles` prop.

### 3. Add backend permissions

In `backend/app/models/requests.py`, update `STATUS_ROLE_PERMISSIONS` if the role should be able to change request statuses:

```python
STATUS_ROLE_PERMISSIONS = {
    "under_review": ["admin", "superuser", "front_desk", "department_chair"],
    "approved": ["admin", "superuser", "department_chair"],
    # ...etc
}
```

Check router-level role lists too. Several routers define `ADMIN_ROLES` or `STAFF_ROLES` constants that may need the new role added.

### 4. Create a user with the new role

Use the Users management page (admin access) or create the user directly in Firestore with `role: "department_chair"`. The backend's `sync_admin_claim()` function in `users.py` syncs the Firebase Auth custom claim automatically.

### Files touched

| File | Change |
|------|--------|
| `frontend/src/config/roleConfig.js` | Define role permissions |
| `backend/app/models/requests.py` | Update status permissions |
| Backend routers (as needed) | Update role constants |

---

## Expanding to another department

Right now DASH serves one department (CS at UTEP). There are a few ways to go about it, and the right one depends on how much isolation departments need from each other.

### Option A: Shared instance with department tagging

The simplest path. Add a `department` field to users and requests, then filter by department everywhere.

What changes:
- Users get a `department` field in their Firestore document
- Requests inherit the submitter's department on creation
- Queries filter by department (admin sees only their department's requests)
- Accounts and inventory get scoped by department too
- Roles stay the same, but an admin in Department A cannot see Department B's data

**Pros:** One deployment, one database, easy to implement.
**Cons:** A bug or outage affects everyone. Departments share Firestore quotas.

### Option B: Separate Firestore collections per department

One deployed app, but with collection prefixes or subcollections:

```
departments/
  cs_department/
    requests/
    users/
    accounts/
    inventory/
  ee_department/
    requests/
    users/
    accounts/
    inventory/
```

**Pros:** Better data isolation within one deployment. Firestore security rules can enforce boundaries at the collection level.
**Cons:** Queries get more complex. Cross-department reporting means reading from multiple collection trees.

### Option C: Separate deployments per department

Each department gets its own Firebase project, Cloud Run service, and Firestore database.

**Pros:** Total isolation. One department's problems cannot touch another. Each department can customize their form configs freely.
**Cons:** More operational overhead. Updates have to go out to each instance separately (CI/CD helps, but it is still more work).

### Which one we would recommend

For a university with 5 to 15 departments, Option A is the most practical starting point. Adding a `department` field is a small change, and Firestore handles the filtering fine. If a department eventually needs heavy customization (different forms, different approval chains), it can be split off into its own deployment (Option C) at that point.

The config-driven form system already supports this well. Each department could have its own subset of request types in `FORM_CONFIGS`, filtered by department at the API level.

### Migration checklist for multi-department support

1. Add `department` field to user documents in Firestore
2. Update `backend/app/routers/users.py` to include department in user creation and the Pydantic schema
3. Add `department` field to request documents (auto-populated from submitter)
4. Update `backend/app/routers/requests.py` queries to filter by department
5. Update `backend/app/routers/accounts.py` to scope accounts by department
6. Update `backend/app/routers/inventory.py` to scope inventory by department
7. Add a department selector to the admin user creation form on the frontend
8. Update `Requests.jsx` Firestore queries to include department filtering
9. Optionally add a department admin role that can manage users within their own department

---

## What would need to change at scale

If DASH went from one department to an entire university, the current design has some spots that would need rethinking.

### Firestore query limitations

Firestore does not do full text search or complex joins. The request list works fine right now because we filter on a few indexed fields (status, requester, assignee). With thousands of active requests across dozens of departments, you would probably want a search service like Algolia or Typesense, or you could export to BigQuery for reporting.

### Notifications

The current notification system uses Firestore documents. At higher volume, Firebase Cloud Messaging (FCM) would be better for push notifications, and a message queue would make sense for email digests rather than polling Firestore from the frontend.

### File storage organization

Uploaded files currently go into Firebase Storage under a flat structure. At scale, organizing by `department/request_id/filename` keeps things manageable and makes it easier to set per-department storage quotas.

### Form configuration management

The `FORM_CONFIGS` dictionary works fine for 9 request types. At 50+ types across many departments, you would want to move form configs into Firestore itself so department admins can create and edit forms without a code deployment. `DynamicForm` would not need to change since it already renders from a config object regardless of where that object comes from.

### Role hierarchy

Five roles work for one department. A university-wide system would probably need something like: university admin > department admin > department staff > faculty > student. The `roleConfig.js` pattern extends naturally to this since each role just gets a different set of routes, menus, and widgets.

### Backend performance

FastAPI on Cloud Run scales horizontally without code changes. The likely bottleneck at scale is Firestore's per-document write limit (1 write per second per document). The sequential ID counter already uses transactions to avoid conflicts, but very high submission rates would need a sharded counter approach.

---

## Wrapping up

Most of the growth this system would see (new forms, new roles, new departments) can happen without rewriting existing code. The config-driven forms and modular routers were built for that. If a future team picks this up, the walkthroughs above should be enough to get started without having to reverse-engineer the codebase from scratch.

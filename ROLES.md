# DASH Role Hierarchy

Roles are listed from highest to lowest privilege. Each role inherits general access patterns but has specific capabilities.

## 1. Super User (`superuser`)
- Full system access — everything an administrator can do
- Manage admin accounts (create, edit, disable other admins)
- **Sprint 5-6 planned features:**
  - System settings page
  - Audit log viewer

## 2. Administrator (`admin`)
- Approve/reject all request types
- Manage non-admin users (create, edit, disable, reset passwords)
- Cannot modify admin or superuser accounts (superuser only)
- View all requests system-wide
- Full inventory and accounts access
- View new hire onboarding progress

## 3. Front Desk (`front_desk`)
- Process requests assigned to them
- Inventory access
- View schedules
- Cannot approve/reject requests (only request more info)

## 4. Faculty (`faculty`)
- Submit new requests (travel auth, reimbursements, etc.)
- View and track their own requests
- Manage their own fund accounts

## 5. New Hire (`new_hire`)
- Dashboard access only
- Onboarding checklist
- Cannot create or view requests

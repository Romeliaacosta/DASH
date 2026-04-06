// Single source of truth for role-based access control.
// Drives route guards (RoleRoute in App.jsx), sidebar visibility (MenuList.jsx),
// and dashboard widget loading (Dashboard.jsx — task 1.3).
//
// Roles: superuser, admin, front_desk, faculty, new_hire

export const roleConfig = {
    // TODO (Sprint 5-6): Add superuser-only features:
    //   - Admin management UI (create/edit/delete admin accounts)
    //   - System settings page (/settings route)
    //   - Audit log viewer (/audit-log route)
    //   - Deployment controls
    superuser: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/users', '/inventory', '/financial', '/newhireprogress'],
        managementItems: ['users', 'schedules', 'inventory', 'accounts', 'new hire progress'],
        dashboardWidgets: ['stats', 'recentRequests', 'myTasks'],
    },
    admin: {
        // Routes this role is allowed to visit (enforced by RoleRoute)
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/users', '/inventory', '/financial', '/newhireprogress'],
        // Management submenu items to render — empty array hides the whole submenu
        managementItems: ['users', 'schedules', 'inventory', 'accounts', 'new hire progress'],
        // Dashboard widget keys loaded by Dashboard.jsx (task 1.3)
        dashboardWidgets: ['stats', 'recentRequests', 'myTasks'],
    },
    front_desk: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/inventory', '/financial'],
        managementItems: ['schedules', 'inventory'],
        dashboardWidgets: ['stats', 'recentRequests', 'myTasks'],
    },
    faculty: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests','/financial'],
        managementItems: [],
        dashboardWidgets: ['stats', 'recentRequests', 'accountBalance'],
    },
    new_hire: {
        // New hires only see the dashboard — no request creation or viewing
        allowedRoutes: ['/dashboard'],
        managementItems: [],
        dashboardWidgets: ['onboardingChecklist'],
    },
};

// Returns true if the given role can access the given route.
export const canAccess = (role, route) =>
    roleConfig[role]?.allowedRoutes.includes(route) ?? false;

// Returns all roles that are allowed to access a given route.
// Used by RoleRoute so route definitions stay in sync with roleConfig.
export const getAllowedRoles = (route) =>
    Object.entries(roleConfig)
        .filter(([, config]) => config.allowedRoutes.includes(route))
        .map(([role]) => role);

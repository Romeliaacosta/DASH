// Single source of truth for role-based access control.
// Drives route guards (RoleRoute in App.jsx), sidebar visibility (MenuList.jsx),
// and dashboard widget loading (Dashboard.jsx — task 1.3).
//
// Roles: superuser, admin, front_desk, faculty, new_hire

export const roleConfig = {
    // TODO (Sprint 5-6): Add superuser-only features:
    //   - System settings page (/settings route)
    //   - Audit log viewer (/audit-log route)
    superuser: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/users', '/inventory', '/financial', '/accounts', '/newhireprogress', '/audit-log','/reconciliation'],
        managementItems: ['users', 'schedules', 'inventory', 'accounts', 'new hire progress', 'audit log', 'reconciliation'],
        dashboardWidgets: ['systemOverview', 'auditLog', 'metric', 'stats', 'recentRequests', 'myTasks'],
    },
    admin: {
        // Routes this role is allowed to visit (enforced by RoleRoute)
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/users', '/inventory', '/financial', '/accounts', '/newhireprogress', '/reconciliation'],
        // Management submenu items to render — empty array hides the whole submenu
        managementItems: ['users', 'schedules', 'inventory', 'accounts', 'new hire progress', 'reconciliation'],
        // Dashboard widget keys loaded by Dashboard.jsx (task 1.3)
        dashboardWidgets: ['metric', 'stats', 'recentRequests', 'myTasks'],
    },
    front_desk: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests', '/inventory', '/financial'],
        managementItems: ['schedules', 'inventory'],
        dashboardWidgets: ['stats', 'recentRequests', 'myTasks'],
    },
    faculty: {
        allowedRoutes: ['/dashboard', '/new-request', '/requests','/financial','/accounts'],
        managementItems: ['accounts'],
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
        .filter(([, config]) => 
            //this checks if the route starts with an allowed path
            //e.g. '/requests/detail/123' matches '/requests'
            config.allowedRoutes.some(allowed => route.startsWith(allowed))
        )
        .map(([role]) => role);

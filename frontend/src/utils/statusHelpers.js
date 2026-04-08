// Shared status helpers — single source of truth for status formatting
// so Requests.jsx, RecentRequestsWidget.jsx, etc. stay consistent.

export const formatStatus = (status) =>
    (status || "unknown").replace(/_/g, " ").toUpperCase();

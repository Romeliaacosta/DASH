import { createContext, useContext, useState, useEffect } from 'react';
import { theme } from 'antd';

const ThemeContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components -- co-located hook is standard for context files
export const useThemeMode = () => useContext(ThemeContext);

// Dark theme — existing DASH tokens
const darkTokens = {
    algorithm: theme.darkAlgorithm,
    token: {
        colorPrimary: '#3b82f6',
        colorBgContainer: '#1a1f2e',
        colorBgLayout: '#0b1120',
        colorBgElevated: '#1a1f2e',
        colorBorder: '#334155',
        colorBorderSecondary: '#334155',
        colorText: '#f1f5f9',
        colorTextSecondary: '#94a3b8',
        colorTextTertiary: '#64748b',
        fontFamily: "'DM Sans', sans-serif",
        borderRadius: 8,
    },
};

// Light theme — same brand blue, light surfaces
const lightTokens = {
    algorithm: theme.defaultAlgorithm,
    token: {
        colorPrimary: '#3b82f6',
        colorBgContainer: '#ffffff',
        colorBgLayout: '#f1f5f9',
        colorBgElevated: '#ffffff',
        colorFillAlter: '#edf0f5',
        colorBorder: '#e5e7eb',
        colorBorderSecondary: '#e5e7eb',
        colorText: '#1e293b',
        colorTextSecondary: '#475569',
        colorTextTertiary: '#94a3b8',
        fontFamily: "'DM Sans', sans-serif",
        borderRadius: 8,
    },
    components: {
        Table: {
            colorBgContainer: '#ffffff',
            headerBg: '#fafafa',
            borderColor: '#e2e8f0',
        },
        Card: {
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
        },
    },
};

// Status tag colors — centralized so components use the theme context
// instead of scattering hex values through JSX.
// eslint-disable-next-line react-refresh/only-export-components -- shared theme constant, not a component
export const STATUS_COLORS = {
    light: {
        submitted: "blue",
        under_review: "orange",
        pending_info: "purple",
        approved: "#52c41a",
        submitted_for_processing: "cyan",
        completed: "#52c41a",
        rejected: "volcano",
        updated_by_requester: "magenta",
        _default: "default",
    },
    dark: {
        submitted: "#38BDF8",
        under_review: "#F59E0B",
        pending_info: "#C084FC",
        approved: "#4ADE80",
        submitted_for_processing: "#22D3EE",
        completed: "#34D399",
        rejected: "#FF7A45",
        updated_by_requester: "#F472B6",
        _default: undefined,
    },
};

// Due-date urgency colors — keyed by urgency level
// eslint-disable-next-line react-refresh/only-export-components -- shared theme constant, not a component
export const DUE_DATE_COLORS = {
    light: { safe: "#52c41a", soon: "gold", overdue: "red", resolved: "default" },
    dark:  { safe: "#4ADE80", soon: "#FBBF24", overdue: "#F87171", resolved: "#9CA3AF" },
};

// Activity-log action colors — keyed by action type
// eslint-disable-next-line react-refresh/only-export-components -- shared theme constant, not a component
export const ACTION_COLORS = {
    light: {
        created:  "#52c41a",
        updated:  "blue",
        deleted:  "volcano",
        comment:  "purple",
        _default: "default",
    },
    dark: {
        created:  "#4ADE80",
        updated:  "#38BDF8",
        deleted:  "#FF7A45",
        comment:  "#C084FC",
        _default: undefined,
    },
};

// AI- assited tag colors
// eslint-disable-next-line react-refresh/only-export-components -- shared theme constant, not a component
export const AI_ASSISTED_COLORS = {
    light: 'purple',
    dark: '#C084FC',
};

const STORAGE_KEY = 'dash-theme-dark';

const ThemeProvider = ({ children }) => {
    const [isDark, setIsDark] = useState(() => {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved !== null ? saved === 'true' : true;
    });

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, String(isDark));
    }, [isDark]);

    const toggleTheme = () => setIsDark((prev) => !prev);
    const themeConfig = isDark ? darkTokens : lightTokens;

    return (
        <ThemeContext.Provider value={{ isDark, toggleTheme, themeConfig }}>
            {children}
        </ThemeContext.Provider>
    );
};

//colors for AI confidence levels
// eslint-disable-next-line react-refresh/only-export-components -- shared theme constant, not a component
export const CONFIDENCE_COLORS = {
    high:   { light: '#16a34a', dark: '#4ADE80' },
    medium: { light: '#d97706', dark: '#FBBF24' },
    low:    { light: '#dc2626', dark: '#F87171' },
};

//general warning color
export const WARNING_COLOR = '#faad14';

export default ThemeProvider;

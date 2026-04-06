import { createContext, useContext, useState, useEffect } from 'react';
import { theme } from 'antd';

const ThemeContext = createContext(null);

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
        colorBgLayout: '#f8fafc',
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
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        },
    },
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

export default ThemeProvider;

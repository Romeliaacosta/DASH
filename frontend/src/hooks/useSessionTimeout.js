// Tracks user activity and auto-logs out after 15 minutes of inactivity.
// Shows a warning modal 1 minute before the session expires so the user
// can choose to stay logged in. Consumed by MainLayout in App.jsx.
//
// Also guards against stale Firebase sessions: Firebase persists auth across
// page refreshes by default. We store the last-active timestamp in
// sessionStorage so that if the user was idle for 15+ minutes and then
// refreshes, they get logged out immediately on load.

import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

const TIMEOUT_MS = 15 * 60 * 1000;   // 15 minutes total
const WARNING_MS = 14 * 60 * 1000;   // warning fires at 14 min (1 min before logout)
const THROTTLE_MS = 30 * 1000;       // only reset timer every 30s to avoid thrashing

const SESSION_KEY = 'dash_last_active'; // sessionStorage key for last activity timestamp

const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll', 'mousemove'];

export default function useSessionTimeout() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [showWarning, setShowWarning] = useState(false);
    const [secondsLeft, setSecondsLeft] = useState(60);

    const timeoutRef = useRef(null);
    const warningRef = useRef(null);
    const countdownRef = useRef(null);
    // eslint-disable-next-line react-hooks/purity -- Date.now() is intentional for session tracking
    const lastActivityRef = useRef(Date.now());
    // Ref mirrors showWarning state so the activity handler can read it
    // without stale closure issues (useCallback captures state at creation time)
    const showWarningRef = useRef(false);

    const clearTimers = useCallback(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        if (warningRef.current) clearTimeout(warningRef.current);
        if (countdownRef.current) clearInterval(countdownRef.current);
    }, []);

    const handleLogout = useCallback(async () => {
        clearTimers();
        showWarningRef.current = false;
        setShowWarning(false);
        setSecondsLeft(60);
        sessionStorage.removeItem(SESSION_KEY);
        try {
            await logout();
            navigate('/login');
        } catch (err) {
            console.error('Session timeout logout failed:', err);
        }
    }, [clearTimers, logout, navigate]);

    const resetTimers = useCallback(() => {
        clearTimers();
        showWarningRef.current = false;
        setShowWarning(false);
        setSecondsLeft(60);

        // Show warning 1 minute before logout and start countdown
        warningRef.current = setTimeout(() => {
            showWarningRef.current = true;
            setShowWarning(true);
            setSecondsLeft(60);

            // Tick down every second so the user sees a live countdown
            countdownRef.current = setInterval(() => {
                setSecondsLeft((prev) => {
                    if (prev <= 1) {
                        clearInterval(countdownRef.current);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }, WARNING_MS);

        // Auto-logout when time is up
        timeoutRef.current = setTimeout(() => {
            handleLogout();
        }, TIMEOUT_MS);
    }, [clearTimers, handleLogout]);

    const handleActivity = useCallback(() => {
        // Once the warning is visible, only the modal buttons should control the flow
        if (showWarningRef.current) return;
        const now = Date.now();
        // Throttle resets so mousemove doesn't fire hundreds of times per second
        if (now - lastActivityRef.current < THROTTLE_MS) return;
        lastActivityRef.current = now;
        // Persist so a page refresh can detect how long the user was actually idle
        sessionStorage.setItem(SESSION_KEY, now.toString());
        resetTimers();
    }, [resetTimers]);

    // User clicked "Stay Logged In" on the warning modal
    const dismissWarning = useCallback(() => {
        showWarningRef.current = false;
        setShowWarning(false);
        setSecondsLeft(60);
        lastActivityRef.current = Date.now();
        resetTimers();
    }, [resetTimers]);

    useEffect(() => {
        if (!user) return; // only track when logged in

        // Firebase restores auth sessions across page refreshes — check if the
        // user was actually idle for too long before we restart the timers
        const stored = sessionStorage.getItem(SESSION_KEY);
        if (stored) {
            const elapsed = Date.now() - parseInt(stored, 10);
            if (elapsed >= TIMEOUT_MS) {
                handleLogout();
                return;
            }
        } else {
            // First load after login — record the start time
            sessionStorage.setItem(SESSION_KEY, Date.now().toString());
        }

        resetTimers();

        ACTIVITY_EVENTS.forEach((event) => {
            window.addEventListener(event, handleActivity, { passive: true });
        });

        return () => {
            clearTimers();
            ACTIVITY_EVENTS.forEach((event) => {
                window.removeEventListener(event, handleActivity);
            });
        };
    }, [user, resetTimers, handleActivity, clearTimers, handleLogout]);

    return { showWarning, secondsLeft, dismissWarning, handleLogout };
}

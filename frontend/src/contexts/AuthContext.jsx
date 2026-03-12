import { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebaseConfig';

const AuthContext = createContext(null);

export const useAuth = () => {
    return useContext(AuthContext);
};

const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [role, setRole] = useState(null);
    const [userProfile, setUserProfile] = useState(null);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setUser(currentUser);

            if (currentUser) {
                // Fetch user profile from Firestore (doc ID = Auth UID)
                try {
                    const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
                    if (userDoc.exists()) {
                        const profile = userDoc.data();
                        setRole(profile.role || null);
                        setUserProfile(profile);
                    } else {
                        setRole(null);
                        setUserProfile(null);
                    }
                } catch (err) {
                    console.error('Failed to fetch user profile:', err);
                    setRole(null);
                    setUserProfile(null);
                }
            } else {
                setRole(null);
                setUserProfile(null);
            }

            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const login = (email, password) => {
        return signInWithEmailAndPassword(auth, email, password);
    };

    const logout = async () => {
        const isDemo = user && !user.uid;
        setRole(null);
        setUserProfile(null);
        setUser(null);
        // Demo users have no Firebase session — just clear state
        if (!isDemo) {
            await signOut(auth);
        }
    };

    const resetPassword = (email) => {
        return sendPasswordResetEmail(auth, email);
    };

    // Demo login — sets a fake user and role without hitting Firebase
    const DEMO_PROFILES = {
        admin: { firstName: 'Admin', lastName: 'Demo', email: 'admin@demo.utep.edu', role: 'admin' },
        front_desk: { firstName: 'Front Desk', lastName: 'Demo', email: 'frontdesk@demo.utep.edu', role: 'front_desk' },
        faculty: { firstName: 'Faculty', lastName: 'Demo', email: 'faculty@demo.utep.edu', role: 'faculty' },
        new_hire: { firstName: 'New Hire', lastName: 'Demo', email: 'newhire@demo.utep.edu', role: 'new_hire' },
    };

    const demoLogin = (demoRole) => {
        const profile = DEMO_PROFILES[demoRole];
        setUser({ email: profile.email, displayName: `${profile.firstName} ${profile.lastName}` });
        setRole(profile.role);
        setUserProfile(profile);
    };

    const value = {
        user,
        loading,
        role,
        userProfile,
        login,
        logout,
        resetPassword,
        demoLogin,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthProvider;

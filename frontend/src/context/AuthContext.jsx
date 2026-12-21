import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
    TOKEN_STORAGE_KEY,
    fetchCurrentUser,
    loginWithGoogleCredential,
    loginWithPassword,
    registerAccount,
    setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);

    const clearSession = useCallback(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem('userEmail');
        setToken(null);
        setUser(null);
    }, []);

    const persistSession = useCallback((data) => {
        localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
        if (data.user?.email) {
            localStorage.setItem('userEmail', data.user.email);
        }
        setToken(data.access_token);
        setUser(data.user);
        return data.user;
    }, []);

    useEffect(() => {
        setUnauthorizedHandler(() => {
            clearSession();
        });
        return () => setUnauthorizedHandler(null);
    }, [clearSession]);

    useEffect(() => {
        let active = true;

        const verifySession = async () => {
            const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
            if (!storedToken) {
                if (active) {
                    setUser(null);
                    setAuthLoading(false);
                }
                return;
            }

            try {
                const profile = await fetchCurrentUser();
                if (active) {
                    setToken(storedToken);
                    setUser(profile);
                    if (profile?.email) {
                        localStorage.setItem('userEmail', profile.email);
                    }
                }
            } catch {
                if (active) {
                    clearSession();
                }
            } finally {
                if (active) {
                    setAuthLoading(false);
                }
            }
        };

        verifySession();
        return () => {
            active = false;
        };
    }, [clearSession]);

    const login = useCallback(async (email, password) => {
        const data = await loginWithPassword(email, password);
        return persistSession(data);
    }, [persistSession]);

    const register = useCallback(async (fullName, email, password) => {
        const data = await registerAccount(fullName, email, password);
        return persistSession(data);
    }, [persistSession]);

    const loginWithGoogle = useCallback(async (credential) => {
        const data = await loginWithGoogleCredential(credential);
        return persistSession(data);
    }, [persistSession]);

    const logout = useCallback(() => {
        clearSession();
        if (window.google?.accounts?.id) {
            window.google.accounts.id.disableAutoSelect();
        }
    }, [clearSession]);

    const value = {
        user,
        token,
        isAuthenticated: Boolean(user && token),
        authLoading,
        login,
        register,
        loginWithGoogle,
        logout,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};


import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAuthConfig } from '../services/api';

const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client';

const loadGoogleScript = () => {
    return new Promise((resolve, reject) => {
        if (window.google?.accounts?.id) {
            resolve(window.google);
            return;
        }

        const existing = document.querySelector(`script[src="${GOOGLE_GSI_SRC}"]`);
        if (existing) {
            existing.addEventListener('load', () => resolve(window.google), { once: true });
            existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In.')), { once: true });
            return;
        }

        const script = document.createElement('script');
        script.src = GOOGLE_GSI_SRC;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve(window.google);
        script.onerror = () => reject(new Error('Failed to load Google Sign-In.'));
        document.head.appendChild(script);
    });
};

const GoogleLogo = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
            fill="#4285F4"
            d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
            fill="#34A853"
            d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
        />
        <path
            fill="#FBBC05"
            d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
        />
        <path
            fill="#EA4335"
            d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
        />
    </svg>
);

const Login = ({ theme }) => {
    const { isAuthenticated, authLoading, login, register, loginWithGoogle } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const redirectTo = location.state?.from?.pathname || '/';

    const [mode, setMode] = useState('login'); // 'login' | 'register'
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');

    const [googleClientId, setGoogleClientId] = useState(
        (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
    );
    const [googleReady, setGoogleReady] = useState(false);
    const [googleConfigLoaded, setGoogleConfigLoaded] = useState(
        Boolean((import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim())
    );
    const googleBtnRef = useRef(null);

    // Fallback to backend public auth config if VITE_GOOGLE_CLIENT_ID is not set at build time
    useEffect(() => {
        if (googleClientId) {
            setGoogleConfigLoaded(true);
            return;
        }

        let active = true;
        getAuthConfig()
            .then((config) => {
                if (active && config?.google_client_id) {
                    setGoogleClientId(config.google_client_id.trim());
                }
            })
            .catch(() => {
                // Backend may be offline or not configured yet
            })
            .finally(() => {
                if (active) setGoogleConfigLoaded(true);
            });

        return () => {
            active = false;
        };
    }, [googleClientId]);

    // Initialize and render the official Google Sign-In button
    useEffect(() => {
        if (!googleClientId || !googleBtnRef.current) return;

        let cancelled = false;

        loadGoogleScript()
            .then((google) => {
                if (cancelled || !googleBtnRef.current || !google?.accounts?.id) return;

                const currentTheme = theme || document.documentElement.getAttribute('data-theme') || 'dark';
                google.accounts.id.initialize({
                    client_id: googleClientId,
                    callback: async (response) => {
                        if (!response?.credential) {
                            setError('Google did not return a valid sign-in credential.');
                            return;
                        }
                        setError('');
                        setInfo('');
                        setSubmitting(true);
                        try {
                            await loginWithGoogle(response.credential);
                            navigate(redirectTo, { replace: true });
                        } catch (err) {
                            setError(
                                err.response?.data?.detail ||
                                'Google sign-in failed. Please try again.'
                            );
                        } finally {
                            setSubmitting(false);
                        }
                    },
                });

                googleBtnRef.current.innerHTML = '';
                google.accounts.id.renderButton(googleBtnRef.current, {
                    type: 'standard',
                    theme: currentTheme === 'light' ? 'outline' : 'filled_black',
                    size: 'large',
                    text: mode === 'register' ? 'signup_with' : 'continue_with',
                    shape: 'pill',
                    width: Math.min(340, googleBtnRef.current.parentElement?.offsetWidth || 320),
                });
                setGoogleReady(true);
            })
            .catch(() => {
                if (!cancelled) {
                    setGoogleReady(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [googleClientId, loginWithGoogle, mode, navigate, redirectTo, theme]);

    if (!authLoading && isAuthenticated) {
        return <Navigate to={redirectTo} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');
        setSubmitting(true);

        try {
            if (mode === 'register') {
                await register(fullName, email, password);
            } else {
                await login(email, password);
            }
            navigate(redirectTo, { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                (mode === 'register'
                    ? 'Could not create your account. Please try again.'
                    : 'Sign in failed. Please check your credentials and try again.')
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleModeSwitch = (nextMode) => {
        setMode(nextMode);
        setError('');
        setInfo('');
    };

    const handleUnconfiguredGoogleClick = () => {
        setError('');
        setInfo(
            'Google Sign-In requires a Google OAuth Client ID. Add GOOGLE_CLIENT_ID to backend/.env (and optionally VITE_GOOGLE_CLIENT_ID to frontend/.env), then restart the servers.'
        );
    };

    return (
        <div className="auth-page-wrapper">
            <div className="step-card auth-card">
                <span className="step-number" style={{ textAlign: 'center' }}>
                    SECURE ACCESS REQUIRED
                </span>
                <h2 className="step-title serif-title auth-heading">
                    {mode === 'login' ? 'Welcome Back' : 'Create Your Account'}
                </h2>
                <p className="auth-subtitle">
                    Sign in to access your Resume Analyzer, Interview Prep, and personal career files.
                </p>

                <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'login'}
                        className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
                        onClick={() => handleModeSwitch('login')}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'register'}
                        className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
                        onClick={() => handleModeSwitch('register')}
                    >
                        Create Account
                    </button>
                </div>

                {error && (
                    <div className="auth-alert auth-alert-error" role="alert">
                        {error}
                    </div>
                )}

                {info && (
                    <div className="auth-alert auth-alert-info" role="status">
                        {info}
                    </div>
                )}

                {/* Google Sign-In Section */}
                <div className="google-auth-section">
                    {googleClientId ? (
                        <div className="google-btn-host">
                            <div ref={googleBtnRef} />
                            {!googleReady && (
                                <p className="auth-helper-text">Loading Google Sign-In...</p>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="google-fallback-btn"
                            onClick={handleUnconfiguredGoogleClick}
                            disabled={submitting || !googleConfigLoaded}
                        >
                            <GoogleLogo />
                            <span>
                                {mode === 'register' ? 'Sign up with Google' : 'Continue with Google'}
                            </span>
                        </button>
                    )}
                </div>

                <div className="auth-divider">
                    <span>or continue with email</span>
                </div>

                <form onSubmit={handleSubmit} className="auth-form">
                    {mode === 'register' && (
                        <div className="auth-field">
                            <label htmlFor="auth-full-name" className="auth-label">
                                Full Name
                            </label>
                            <input
                                id="auth-full-name"
                                type="text"
                                className="input-field"
                                placeholder="e.g. Priya Sharma"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                autoComplete="name"
                                required
                            />
                        </div>
                    )}

                    <div className="auth-field">
                        <label htmlFor="auth-email" className="auth-label">
                            Email Address
                        </label>
                        <input
                            id="auth-email"
                            type="email"
                            className="input-field"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            required
                        />
                    </div>

                    <div className="auth-field">
                        <label htmlFor="auth-password" className="auth-label">
                            Password
                        </label>
                        <div className="auth-password-wrap">
                            <input
                                id="auth-password"
                                type={showPassword ? 'text' : 'password'}
                                className="input-field auth-password-input"
                                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                                minLength={mode === 'register' ? 8 : undefined}
                                required
                            />
                            <button
                                type="button"
                                className="auth-password-toggle"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        className="pill-button auth-submit-btn"
                        disabled={submitting}
                    >
                        {submitting
                            ? 'PLEASE WAIT...'
                            : mode === 'login'
                                ? 'SIGN IN'
                                : 'CREATE ACCOUNT'}
                    </button>
                </form>

                <p className="auth-security-note">
                    All resume scans and mock interview files are protected and only accessible after sign-in.
                </p>
            </div>
        </div>
    );
};

export default Login;

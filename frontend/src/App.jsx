import React, { useEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import ResumeAnalyzer from './pages/ResumeAnalyzer';
import InterviewPrep from './pages/InterviewPrep';
import Login from './pages/Login';
import Billing from './pages/Billing';
import Home from './pages/Home';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';

const Footer = () => (
    <footer className="site-footer">
        <div className="landing-container footer-inner">
            <div className="footer-brand">
                <Link to="/" className="footer-logo">CareerPrep<span>.AI</span></Link>
                <p>AI-Powered Career Intelligence.</p>
            </div>
            <nav className="footer-links" aria-label="Footer navigation">
                <Link to="/#pricing">Pricing</Link>
                <Link to="/resume">Resume Analyzer</Link>
                <Link to="/interview">AI Interview</Link>
                <a href="https://github.com/adityaprasadsahu-aps/CareerView.AI" target="_blank" rel="noopener noreferrer">GitHub</a>
            </nav>
            <p className="footer-copy">&copy; {new Date().getFullYear()} CareerPrep.AI</p>
        </div>
    </footer>
);

const AppShell = ({ theme }) => {
    const { isAuthenticated, user, logout } = useAuth();
    const [menuOpen, setMenuOpen] = useState(false);
    const [accountOpen, setAccountOpen] = useState(false);
    const accountRef = useRef(null);
    const location = useLocation();
    const initials = (user?.full_name || user?.email || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');

    useEffect(() => {
        setMenuOpen(false);
        setAccountOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        const closeAccount = (event) => {
            if (accountRef.current && !accountRef.current.contains(event.target)) setAccountOpen(false);
        };
        document.addEventListener('mousedown', closeAccount);
        return () => document.removeEventListener('mousedown', closeAccount);
    }, []);

    return (
        <div className="app-shell">
            <header className="site-header">
                <div className="landing-container header-inner">
                    <Link to="/" className="brand-logo" aria-label="CareerPrep.AI home">
                        <span className="brand-mark">CP</span>
                        <span>CareerPrep<span>.AI</span></span>
                    </Link>
                    <button type="button" className="mobile-menu-button" onClick={() => setMenuOpen(prev => !prev)} aria-expanded={menuOpen} aria-label="Toggle navigation">
                        <span /><span /><span />
                    </button>
                    <nav className={`site-nav ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
                        <Link to="/#pricing">Pricing</Link>
                        <a href="https://github.com/adityaprasadsahu-aps/CareerView.AI" target="_blank" rel="noopener noreferrer">GitHub</a>
                        <Link to="/resume">Resume</Link>
                        <Link to="/interview">Interview</Link>
                        <div className="account-menu" ref={accountRef}>
                            <button type="button" className="profile-button" onClick={() => setAccountOpen(prev => !prev)} aria-expanded={accountOpen} aria-label="Open account menu">
                                {isAuthenticated && user?.avatar_url ? (
                                    <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" />
                                ) : isAuthenticated ? (
                                    <span>{initials}</span>
                                ) : (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4" /><path d="M4 21c.8-4.2 3.5-6 8-6s7.2 1.8 8 6" /></svg>
                                )}
                            </button>
                            {accountOpen && (
                                <div className="account-dropdown">
                                    {isAuthenticated ? (
                                        <>
                                            <div className="account-summary">
                                                <strong>{user?.full_name || 'My Account'}</strong>
                                                <span>{user?.email}</span>
                                            </div>
                                            <Link to="/billing">My Account / Billing</Link>
                                            <button type="button" onClick={logout}>Logout</button>
                                        </>
                                    ) : (
                                        <>
                                            <Link to="/login">Login</Link>
                                            <Link to="/login" state={{ mode: 'register' }}>Sign Up</Link>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </nav>
                </div>
            </header>

            <div className="route-content">
                <Routes>
                    <Route path="/login" element={<Login theme={theme} />} />
                    <Route path="/" element={<Home />} />
                    <Route path="/resume" element={<ResumeAnalyzer />} />
                    <Route path="/interview" element={<InterviewPrep />} />
                    <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </div>
            <Footer />
        </div>
    );
};

function App() {
    const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    return (
        <Router>
            <AuthProvider>
                <AppShell theme={theme} />
            </AuthProvider>
        </Router>
    );
}

export default App;

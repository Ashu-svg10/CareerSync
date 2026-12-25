import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Icon = ({ children, size = 24 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
    </svg>
);

const Home = () => {
    const { isAuthenticated } = useAuth();
    const [activePreview, setActivePreview] = useState('resume');
    const location = useLocation();

    useEffect(() => {
        if (location.hash) {
            window.requestAnimationFrame(() => {
                document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' });
            });
        }
    }, [location.hash]);

    return (
        <main className="landing-page">
            <section className="landing-hero">
                <div className="landing-container hero-grid">
                    <div className="hero-copy">
                        <div className="eyebrow">CareerPrep.AI · AI-Powered Career Intelligence</div>
                        <h1>Prepare Smarter.<br /><span>Interview Better.</span> Build Confidence.</h1>
                        <p className="hero-description">
                            Analyze your resume, practice realistic AI-powered technical interviews,
                            and discover what to improve — all in one focused career preparation platform.
                        </p>
                        <div className="hero-actions">
                            <Link className="landing-button primary" to={isAuthenticated ? '/resume' : '/login'}>
                                Get Started Free
                                <Icon size={18}><path d="M5 12h14M13 6l6 6-6 6" /></Icon>
                            </Link>
                            <a className="landing-button secondary" href="#how-it-works">See How It Works</a>
                        </div>
                        <p className="trial-note">
                            <strong>Try for free:</strong> Choose one — Resume Analysis or AI Interview.
                            The shared free credit is used only once.
                        </p>
                    </div>

                    <div className="hero-preview" aria-label="CareerPrep.AI product preview">
                        <div className="preview-window">
                            <div className="preview-topbar">
                                <div className="preview-dots"><i /><i /><i /></div>
                                <span>Career readiness</span>
                                <div className="preview-avatar">CP</div>
                            </div>
                            <div className="preview-body">
                                <div className="preview-sidebar">
                                    <button className={activePreview === 'resume' ? 'active' : ''} onClick={() => setActivePreview('resume')}>
                                        <Icon size={18}><path d="M14 2H6a2 2 0 0 0-2 2v16h16V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></Icon>
                                        Resume
                                    </button>
                                    <button className={activePreview === 'interview' ? 'active' : ''} onClick={() => setActivePreview('interview')}>
                                        <Icon size={18}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M8 21l4-2 4 2M8 9h8M8 13h5" /></Icon>
                                        Interview
                                    </button>
                                </div>
                                {activePreview === 'resume' ? (
                                    <div className="preview-score">
                                        <div>
                                            <span className="preview-label">ATS Compatibility</span>
                                            <strong>86</strong>
                                            <span className="preview-status">Strong match</span>
                                        </div>
                                        <div className="preview-ring"><span>86%</span></div>
                                        <div className="preview-insights">
                                            <span>Skills</span><b>12 detected</b>
                                            <span>Keywords</span><b>8 missing</b>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="preview-chat">
                                        <div className="chat-question">
                                            <b>AI Interviewer</b>
                                            <p>Describe how you would improve this system's scalability.</p>
                                        </div>
                                        <div className="chat-answer">
                                            <b>You</b>
                                            <p>I would start by identifying bottlenecks, then evaluate caching and horizontal scaling.</p>
                                        </div>
                                        <div className="chat-progress"><span /></div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="landing-section" id="features">
                <div className="landing-container">
                    <div className="section-heading">
                        <div>
                            <span className="section-kicker">Preparation tools</span>
                            <h2>Everything you need to get career-ready</h2>
                        </div>
                        <p>Practical AI assistance for the two decisions that shape your next career move.</p>
                    </div>
                    <div className="feature-grid">
                        <article className="feature-card">
                            <div className="feature-icon blue">
                                <Icon size={26}><path d="M14 2H6a2 2 0 0 0-2 2v16h16V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></Icon>
                            </div>
                            <span className="feature-number">01</span>
                            <h3>AI Resume Analysis</h3>
                            <p>Understand how your resume performs and what to improve before you apply.</p>
                            <ul>
                                <li>ATS compatibility score</li>
                                <li>Skills and keyword analysis</li>
                                <li>Strengths and weaknesses</li>
                                <li>Actionable recommendations</li>
                            </ul>
                            <Link className="feature-link" to="/resume">Analyze Your Resume <Icon size={16}><path d="M5 12h14M13 6l6 6-6 6" /></Icon></Link>
                        </article>

                        <article className="feature-card featured">
                            <div className="feature-icon violet">
                                <Icon size={26}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M8 21l4-2 4 2M8 9h8M8 13h5" /></Icon>
                            </div>
                            <span className="feature-number">02</span>
                            <h3>AI-Powered Interviews</h3>
                            <p>Practice technical conversations with an AI interviewer tailored to your target role.</p>
                            <ul>
                                <li>Role and resume-informed questions</li>
                                <li>Text and voice interview modes</li>
                                <li>Adaptive conversation</li>
                                <li>Final performance report</li>
                            </ul>
                            <Link className="feature-link" to="/interview">Start an Interview <Icon size={16}><path d="M5 12h14M13 6l6 6-6 6" /></Icon></Link>
                        </article>
                    </div>
                </div>
            </section>

            <section className="landing-section soft" id="how-it-works">
                <div className="landing-container">
                    <div className="section-heading centered">
                        <span className="section-kicker">How it works</span>
                        <h2>Start improving in three simple steps</h2>
                    </div>
                    <div className="steps-grid">
                        {[
                            ['1', 'Create Your Account', 'Sign up to access CareerPrep.AI and your preparation tools.'],
                            ['2', 'Choose Your Path', 'Upload a resume for analysis or start an AI interview.'],
                            ['3', 'Analyze and Improve', 'Use actionable insights and interview feedback to improve.'],
                        ].map(([number, title, text]) => (
                            <article className="step-item" key={number}>
                                <div className="step-badge">{number}</div>
                                <h3>{title}</h3>
                                <p>{text}</p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="landing-section" id="experience">
                <div className="landing-container">
                    <div className="section-heading">
                        <div>
                            <span className="section-kicker">Interview depth</span>
                            <h2>Choose the right level for your preparation</h2>
                        </div>
                        <p>Levels describe interview depth, not a fixed assumption about years of experience.</p>
                    </div>
                    <div className="level-grid">
                        {[
                            ['Fresher', 'For students, recent graduates and entry-level learners.', 'Fundamental concepts and basic problem-solving, including relevant resume and project questions.'],
                            ['Intermediate', 'For learners developing practical technical experience.', 'Applied knowledge, project implementation, problem-solving and realistic scenarios.'],
                            ['Professional', 'For experienced learners preparing for demanding roles.', 'Advanced concepts, architecture discussions, practical scenarios and deeper problem-solving.'],
                        ].map(([name, audience, focus]) => (
                            <article className="level-card" key={name}>
                                <span className="level-label">{name}</span>
                                <h3>{audience}</h3>
                                <p>{focus}</p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="landing-section soft" id="resume">
                <div className="landing-container resume-showcase">
                    <div className="resume-preview">
                        <div className="resume-toolbar"><b>Resume analysis</b><span>Complete</span></div>
                        <div className="resume-content">
                            <div className="resume-score"><strong>86</strong><span>ATS score</span></div>
                            <div className="resume-bars">
                                <p><span>Skills match</span><b>92%</b></p><div><i style={{ width: '92%' }} /></div>
                                <p><span>Experience relevance</span><b>84%</b></p><div><i style={{ width: '84%' }} /></div>
                                <p><span>Keyword coverage</span><b>78%</b></p><div><i style={{ width: '78%' }} /></div>
                            </div>
                        </div>
                    </div>
                    <div className="resume-copy">
                        <span className="section-kicker">AI Resume Analyzer</span>
                        <h2>Know exactly what to improve</h2>
                        <p>Get a clear, structured assessment of your resume’s ATS compatibility and career readiness.</p>
                        <ul className="check-list">
                            <li>ATS compatibility and resume quality</li>
                            <li>Skills and missing keyword analysis</li>
                            <li>Strengths, weaknesses and recommendations</li>
                        </ul>
                        <Link className="landing-button primary" to="/resume">Analyze My Resume</Link>
                    </div>
                </div>
            </section>

            <section className="landing-section" id="pricing">
                <div className="landing-container pricing-layout">
                    <div className="pricing-copy">
                        <span className="section-kicker">One simple package</span>
                        <h2>Prepare across both tools</h2>
                        <p>Buy a single package once and continue practicing without monthly subscriptions.</p>
                    </div>
                    <article className="pricing-card">
                        <div className="pricing-head">
                            <div>
                                <span>CareerPrep.AI Package</span>
                                <h3>One-time access</h3>
                            </div>
                            <div className="price">₹40</div>
                        </div>
                        <ul>
                            <li><Icon size={18}><path d="M20 6L9 17l-5-5" /></Icon><b>3 AI Interviews</b></li>
                            <li><Icon size={18}><path d="M20 6L9 17l-5-5" /></Icon><b>2 Resume Analyses</b></li>
                            <li><Icon size={18}><path d="M20 6L9 17l-5-5" /></Icon><span>Resume and interview credits</span></li>
                        </ul>
                        <Link className="landing-button primary full" to={isAuthenticated ? '/billing' : '/login'}>
                            {isAuthenticated ? 'Get the Package' : 'Purchase Package'}
                        </Link>
                    </article>
                </div>
            </section>

            <section className="final-cta">
                <div className="landing-container final-cta-inner">
                    <div>
                        <span className="section-kicker">Make your next move count</span>
                        <h2>Your Next Opportunity Starts With Better Preparation.</h2>
                    </div>
                    <Link className="landing-button light" to={isAuthenticated ? '/resume' : '/login'}>Get Started Free</Link>
                </div>
            </section>
        </main>
    );
};

export default Home;

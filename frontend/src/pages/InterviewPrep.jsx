import React, { useState, useRef, useEffect } from 'react';
import {
    startInterview,
    sendChatMessage,
    endInterview,
    transcribeVoiceAnswer,
    getVoiceWebSocketUrl,
} from '../services/api';
import { useAuth } from '../context/AuthContext';
import BillingPanel from '../components/BillingPanel';

const POPULAR_ROLES = [
    "Software Engineer",
    "Data Scientist",
    "Product Manager",
    "AI/ML Engineer",
    "Frontend Developer",
    "Backend Developer",
    "Full Stack Developer",
    "DevOps Engineer",
    "UI/UX Designer",
    "Business Analyst",
    "Marketing Manager",
    "Other"
];

const DIFFICULTIES = [
    { label: "Fresher", value: "Easy" },
    { label: "Intermediate", value: "Medium" },
    { label: "Professional", value: "Hard" },
];

const createWavBlob = (chunks, sampleRate) => {
    const sampleCount = chunks.reduce((total, chunk) => total + chunk.length, 0);
    const dataSize = sampleCount * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const samples = new Float32Array(sampleCount);
    let sampleOffset = 0;

    chunks.forEach(chunk => {
        samples.set(chunk, sampleOffset);
        sampleOffset += chunk.length;
    });

    const writeString = (offset, value) => {
        for (let index = 0; index < value.length; index++) {
            view.setUint8(offset + index, value.charCodeAt(index));
        }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    for (let index = 0; index < sampleCount; index++) {
        const sample = Math.max(-1, Math.min(1, samples[index]));
        view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }

    return new Blob([buffer], { type: "audio/wav" });
};

const InterviewPrep = () => {
    const { user, token, isAuthenticated } = useAuth();

    // Session State
    const [step, setStep] = useState(1); // 1 = Setup, 2 = Chat
    const [sessionId, setSessionId] = useState(null);
    const [loading, setLoading] = useState(false);

    // Form Inputs
    const [email, setEmail] = useState(user?.email || "");
    const [jobRole, setJobRole] = useState("");
    const [customRole, setCustomRole] = useState("");
    const [difficulty, setDifficulty] = useState("Medium");
    const [resumeFile, setResumeFile] = useState(null);

    // Chat State
    const [messages, setMessages] = useState([]); // Array of { sender: 'ai'|'user', text: '' }
    const [input, setInput] = useState("");
    const [showEndModal, setShowEndModal] = useState(false);
    const [ending, setEnding] = useState(false);
    const [interviewEnded, setInterviewEnded] = useState(false);
    const [report, setReport] = useState(null);

    // Interview Mode
    const [interviewMode, setInterviewMode] = useState("text");

    // Voice Interview State
    const [isListening, setIsListening] = useState(false);
    const [voiceSupported, setVoiceSupported] = useState(false);
    const [voiceTranscript, setVoiceTranscript] = useState("");
    const [voiceError, setVoiceError] = useState("");
    const [voiceLoading, setVoiceLoading] = useState(false);
    const [microphoneStarting, setMicrophoneStarting] = useState(false);
    const [transcribing, setTranscribing] = useState(false);

    const websocketRef = useRef(null);
    const audioRef = useRef(null);
    const mediaStreamRef = useRef(null);
    const audioContextRef = useRef(null);
    const audioSourceRef = useRef(null);
    const audioProcessorRef = useRef(null);
    const silenceGainRef = useRef(null);
    const sampleChunksRef = useRef([]);
    const recordingSampleRateRef = useRef(0);

    // Auto-scroll to bottom
    const chatEndRef = useRef(null);
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Sync email with the authenticated account
    useEffect(() => {
        if (user?.email) {
            setEmail(user.email);
        }
    }, [user]);

    const releaseAudioCapture = React.useCallback(() => {
        if (audioProcessorRef.current) {
            audioProcessorRef.current.onaudioprocess = null;
            audioProcessorRef.current.disconnect();
            audioProcessorRef.current = null;
        }
        if (audioSourceRef.current) {
            audioSourceRef.current.disconnect();
            audioSourceRef.current = null;
        }
        if (silenceGainRef.current) {
            silenceGainRef.current.disconnect();
            silenceGainRef.current = null;
        }
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
            mediaStreamRef.current = null;
        }
        if (audioContextRef.current) {
            const audioContext = audioContextRef.current;
            audioContextRef.current = null;
            if (audioContext.state !== "closed") {
                audioContext.close().catch(error => {
                    console.error("Could not close the microphone audio context:", error);
                });
            }
        }
    }, []);

    useEffect(() => {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        setVoiceSupported(Boolean(navigator.mediaDevices?.getUserMedia && AudioContextConstructor));

        return () => {
            releaseAudioCapture();
            if (websocketRef.current) {
                websocketRef.current.close();
            }
        };
    }, [releaseAudioCapture]);

    // --- HANDLERS ---
    const connectVoiceWebSocket = (id) => {
        const ws = new WebSocket(getVoiceWebSocketUrl(id, token));

        websocketRef.current = ws;

        ws.onopen = () => {
            console.log("Voice interview connected.");
        };

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.type === "initial_audio") {
                if (data.audio_url) {
                    const audio = new Audio(data.audio_url);
                    audioRef.current = audio;

                    audio.play().catch(error => {
                        console.error("Initial audio playback failed:", error);
                    });
                }
            }
            if (data.type === "interviewer_response") {
                setMessages(prev => [
                    ...prev,
                    { sender: "ai", text: data.content }
                ]);

                if (data.audio_url) {
                    if (audioRef.current) {
                        audioRef.current.pause();
                    }

                    const audio = new Audio(data.audio_url);
                    audioRef.current = audio;

                    audio.play().catch(error => {
                        console.error("Audio playback failed:", error);
                    });
                }

                setVoiceLoading(false);
            }

            if (data.type === "error") {
                console.error("Voice interview error:", data.message);
                setVoiceLoading(false);
            }

            if (data.type === "session_ended") {
                console.log("Voice interview ended.");
            }
        };

        ws.onerror = (error) => {
            console.error("WebSocket error:", error);
            setVoiceLoading(false);
        };

        ws.onclose = () => {
            console.log("Voice interview disconnected.");
        };
    };
    const handleVoiceSubmit = () => {
        const answer = voiceTranscript.trim();

        if (!answer || !websocketRef.current || websocketRef.current.readyState !== WebSocket.OPEN) {
            alert("Please provide an answer and ensure the voice connection is active.");
            return;
        }

        setMessages(prev => [
            ...prev,
            { sender: "user", text: answer }
        ]);

        setVoiceTranscript("");
        setVoiceLoading(true);

        websocketRef.current.send(JSON.stringify({
            type: "answer",
            content: answer
        }));
    };
    const startListening = async () => {
        if (!voiceSupported || isListening || voiceLoading || microphoneStarting) return;

        setMicrophoneStarting(true);
        setVoiceError("");
        setVoiceTranscript("");
        sampleChunksRef.current = [];

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1 }
            });
            mediaStreamRef.current = stream;

            const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
            const audioContext = new AudioContextConstructor();
            audioContextRef.current = audioContext;
            await audioContext.resume();

            const source = audioContext.createMediaStreamSource(stream);
            const processor = audioContext.createScriptProcessor(4096, 1, 1);
            const silenceGain = audioContext.createGain();
            silenceGain.gain.value = 0;

            processor.onaudioprocess = event => {
                sampleChunksRef.current.push(
                    new Float32Array(event.inputBuffer.getChannelData(0))
                );
                event.outputBuffer.getChannelData(0).fill(0);
            };

            source.connect(processor);
            processor.connect(silenceGain);
            silenceGain.connect(audioContext.destination);

            audioSourceRef.current = source;
            audioProcessorRef.current = processor;
            silenceGainRef.current = silenceGain;
            recordingSampleRateRef.current = audioContext.sampleRate;
            setIsListening(true);
        } catch (error) {
            releaseAudioCapture();
            console.error("Could not start microphone recording:", error);
            if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
                setVoiceError("Microphone access was denied. Allow microphone access in your browser settings.");
            } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
                setVoiceError("No microphone was found. Check that a microphone is connected and enabled.");
            } else {
                setVoiceError(error.message || "Could not start microphone recording.");
            }
        } finally {
            setMicrophoneStarting(false);
        }
    };

    const stopListening = async () => {
        if (!isListening) return;

        setIsListening(false);
        const sampleChunks = sampleChunksRef.current;
        sampleChunksRef.current = [];
        const sampleRate = recordingSampleRateRef.current;
        releaseAudioCapture();

        const audio = createWavBlob(sampleChunks, sampleRate);
        if (audio.size <= 44) {
            setVoiceError("No audio was recorded. Try again and speak after recording starts.");
            return;
        }

        setVoiceLoading(true);
        setTranscribing(true);
        setVoiceError("");
        try {
            const transcript = await transcribeVoiceAnswer(sessionId, audio);
            setVoiceTranscript(transcript);
            if (!transcript.trim()) {
                setVoiceError("No speech was detected. Try again and speak after recording starts.");
            }
        } catch (error) {
            console.error("Murf Finch-Indic transcription failed:", error);
            setVoiceError(
                error.response?.data?.detail ||
                error.message ||
                "Murf Finch-Indic could not transcribe this recording. Please try again."
            );
        } finally {
            setVoiceLoading(false);
            setTranscribing(false);
        }
    };
    const handleStart = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            localStorage.setItem('userEmail', email);
            const finalJobRole = jobRole === "Other" ? customRole : jobRole;
            if (!resumeFile) {
                alert("Please upload your resume as a PDF.");
                return;
            }

            const data = await startInterview(email, finalJobRole, difficulty, resumeFile);
            window.dispatchEvent(new Event('billing:refresh'));
            setSessionId(data.session_id);
            setMessages([{ sender: 'ai', text: data.message }]);
            setStep(2);
            if (interviewMode === "voice") {
                const audio = new Audio();

                // We'll add the initial audio URL in the next backend update.
                audioRef.current = audio;
            }

            // Connect voice services only when Voice Interview is selected
            if (interviewMode === "voice") {
                connectVoiceWebSocket(data.session_id);
            } // Move to Chat Screen
        } catch (error) {
            console.error(error);
            if (error.response?.status === 401) return;
            alert(error.response?.data?.detail || "Failed to start interview. Please check your backend connection.");
        } finally {
            setLoading(false);
        }
    };

    const handleSend = async (e) => {
        e.preventDefault();
        if (!input.trim() || loading) return;

        const userText = input;
        setInput(""); // Clear input

        // Add User Message immediately
        setMessages(prev => [...prev, { sender: 'user', text: userText }]);
        setLoading(true);

        try {
            const data = await sendChatMessage(sessionId, userText);
            // Add AI Response
            setMessages(prev => [...prev, { sender: 'ai', text: data.message }]);
        } catch (error) {
            console.error(error);
            if (error.response?.status === 401) return;
            alert("Error sending message. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleEndSession = async () => {
        if (!sessionId || ending) return;

        setEnding(true);
        try {
            const data = await endInterview(sessionId);
            setInterviewEnded(true);
            setShowEndModal(false);

            if (websocketRef.current) {
                websocketRef.current.close();
                websocketRef.current = null;
            }
            if (audioRef.current) {
                audioRef.current.pause();
            }

            if (isAuthenticated) {
                setReport(data.report);
                setMessages(prev => [...prev, { sender: 'ai', text: data.report }]);
            } else {
                setMessages(prev => [...prev, { sender: 'ai', text: 'Your interview is complete. Log in or sign up to view your full performance report.' }]);
            }
        } catch (error) {
            console.error(error);
            if (error.response?.status === 401) return;
            alert(error.response?.data?.detail || "Could not generate the interview report. Please try again.");
        } finally {
            setEnding(false);
        }
    };

    const handleNewInterview = () => {
        setStep(1);
        setShowEndModal(false);
        setSessionId(null);
        setMessages([]);
        setInterviewEnded(false);
        setInput("");
        setVoiceTranscript("");
    };

    // --- MODAL COMPONENTS ---
    const EndSessionModal = () => {
        if (!showEndModal) return null;

        return (
            <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(0, 0, 0, 0.7)',
                backdropFilter: 'blur(10px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000,
                padding: '20px'
            }}>
                <div className="step-card" style={{ maxWidth: '450px', width: '100%', margin: 0, textAlign: 'center' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '20px' }}>⚠️</div>
                    <h2 className="serif-title" style={{ fontSize: '1.8rem', marginBottom: '15px' }}>End Interview?</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '30px', lineHeight: '1.6' }}>
                        Your interview transcript is saved. Gemini will review the complete conversation and generate your final report.
                    </p>
                    <div style={{ display: 'flex', gap: '15px' }}>
                        <button
                            onClick={handleEndSession}
                            disabled={ending || loading || voiceLoading || isListening}
                            className="pill-button"
                            style={{ flex: 1, background: 'var(--primary-gradient)', color: '#0c111d' }}
                        >
                            {ending ? "GENERATING REPORT..." : "END & GET REPORT"}
                        </button>
                        <button
                            onClick={() => setShowEndModal(false)}
                            disabled={ending}
                            className="pill-button"
                            style={{ flex: 1, background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-main)', boxShadow: 'none' }}
                        >
                            CANCEL
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="analyzer-wrapper">
            {step === 1 && <BillingPanel />}
            <h1 className="serif-title" style={{ textAlign: 'center', marginBottom: '40px' }}>
                AI Mock Interview
            </h1>

            {/* STEP 1: SETUP SCREEN */}
            {step === 1 && (
                <div className="result-flow">
                    <form onSubmit={handleStart} className="stepped-form">
                        <div className="step-card">
                            <span className="step-number">STEP 01. IDENTIFICATION</span>
                            <h2 className="step-title serif-title">Enter Your Details</h2>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                <div className="secure-input-wrapper">
                                    <span className="secure-badge">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                        </svg>
                                        Verified Signed-In Account
                                    </span>
                                    <input
                                        type="email"
                                        className="input-field"
                                        value={email}
                                        readOnly
                                        placeholder="Signed-in account email"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="step-card">
                            <span className="step-number">STEP 02. RESUME</span>
                            <h2 className="step-title serif-title">Upload Your Resume</h2>
                            <input
                                type="file"
                                className="input-field"
                                accept="application/pdf,.pdf"
                                onChange={e => setResumeFile(e.target.files?.[0] || null)}
                                required
                            />
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '10px' }}>
                                Extracted resume text is saved with the session and used to tailor questions to your skills and experience.
                            </p>
                        </div>

                        <div className="step-card">
                            <span className="step-number">STEP 03. TARGETING</span>
                            <h2 className="step-title serif-title">Set Your Role & Difficulty</h2>
                            <div style={{ marginBottom: '20px' }}>
                                <label style={{
                                    display: 'block',
                                    marginBottom: '12px',
                                    color: 'var(--text-muted)',
                                    fontWeight: '600'
                                }}>
                                    INTERVIEW MODE
                                </label>

                                <div style={{
                                    display: 'flex',
                                    gap: '12px',
                                    flexWrap: 'wrap'
                                }}>
                                    <button
                                        type="button"
                                        className="pill-button"
                                        onClick={() => setInterviewMode("text")}
                                        style={{
                                            background: interviewMode === "text"
                                                ? 'var(--primary-gradient)' : 'transparent',
                                            color: interviewMode === "text"
                                                ? '#0c111d' : 'var(--text-main)',
                                            border: '1px solid var(--border)'
                                        }}
                                    >
                                        TEXT INTERVIEW
                                    </button>

                                    <button
                                        type="button"
                                        className="pill-button"
                                        onClick={() => setInterviewMode("voice")}
                                        style={{
                                            background: interviewMode === "voice"
                                                ? 'var(--primary-gradient)' : 'transparent',
                                            color: interviewMode === "voice"
                                                ? '#0c111d' : 'var(--text-main)',
                                            border: '1px solid var(--border)'
                                        }}
                                    >
                                        VOICE INTERVIEW
                                    </button>
                                </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                                <select
                                    className="input-field"
                                    value={jobRole}
                                    onChange={e => setJobRole(e.target.value)}
                                    required
                                >
                                    <option value="" disabled hidden>Select Your Domain</option>
                                    {POPULAR_ROLES.map((role) => (
                                        <option key={role} value={role}>{role}</option>
                                    ))}
                                </select>

                                {jobRole === "Other" && (
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. Senior Frontend Developer"
                                        value={customRole}
                                        onChange={(e) => setCustomRole(e.target.value)}
                                        required
                                    />
                                )}

                                <div style={{ display: 'flex', gap: '15px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                    {DIFFICULTIES.map((diff) => (
                                        <button
                                            key={diff.value}
                                            type="button"
                                            onClick={() => setDifficulty(diff.value)}
                                            className="pill-button"
                                            style={{
                                                background: difficulty === diff.value ? 'var(--primary-gradient)' : 'transparent',
                                                color: difficulty === diff.value ? '#ffffff' : 'var(--text-main)',
                                                border: difficulty === diff.value ? 'none' : '1px solid var(--border)',
                                                boxShadow: difficulty === diff.value ? '0 4px 15px rgba(79, 70, 229, 0.25)' : 'none',
                                                padding: '10px 25px',
                                                fontSize: '0.8rem'
                                            }}
                                        >
                                            {diff.label.toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div style={{ textAlign: 'center' }}>
                            <button type="submit" disabled={loading} className="pill-button">
                                {loading ? "INITIALIZING AI..." : "START INTERVIEW"}
                            </button>
                        </div>
                    </form>
                </div >
            )}

            {/* STEP 2: CHAT SCREEN */}
            {
                step === 2 && (
                    <div className="step-card" style={{ maxWidth: '900px', margin: '0 auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
                            <div>
                                <span className="step-number">LIVE INTERVIEW</span>
                                <h2 className="step-title serif-title" style={{ marginTop: '10px' }}>
                                    {jobRole} — <span style={{ color: 'var(--primary)' }}>{difficulty}</span>
                                </h2>
                            </div>
                            {interviewEnded ? (
                                <button
                                    onClick={handleNewInterview}
                                    className="pill-button"
                                    style={{ padding: '8px 20px', fontSize: '0.75rem' }}
                                >
                                    NEW INTERVIEW
                                </button>
                            ) : (
                                <button
                                    onClick={() => setShowEndModal(true)}
                                    disabled={loading || voiceLoading || isListening}
                                    className="pill-button"
                                    style={{
                                        background: 'transparent',
                                        border: '1px solid #e74c3c',
                                        color: '#e74c3c',
                                        padding: '8px 20px',
                                        fontSize: '0.75rem',
                                        boxShadow: 'none'
                                    }}
                                >
                                    END SESSION
                                </button>
                            )}
                        </div>

                        <div style={{
                            background: 'var(--input-bg)',
                            borderRadius: '12px',
                            padding: '20px',
                            minHeight: '450px',
                            maxHeight: '550px',
                            overflowY: 'auto',
                            marginBottom: '20px',
                            border: '1px solid var(--border)'
                        }}>
                            {messages.map((msg, index) => (
                                <div
                                    key={index}
                                    style={{
                                        marginBottom: '20px',
                                        display: 'flex',
                                        justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start'
                                    }}
                                >
                                    <div style={{
                                        maxWidth: '80%',
                                        padding: '15px 20px',
                                        borderRadius: '16px',
                                        background: msg.sender === 'user' ? 'var(--primary-gradient)' : 'var(--glass-bg)',
                                        color: msg.sender === 'user' ? '#0c111d' : 'var(--text-main)',
                                        border: msg.sender === 'user' ? 'none' : '1px solid var(--border)',
                                        boxShadow: msg.sender === 'user' ? '0 4px 15px rgba(197, 160, 89, 0.2)' : 'none'
                                    }}>
                                        <div style={{
                                            fontSize: '0.65rem',
                                            marginBottom: '6px',
                                            opacity: 0.7,
                                            textTransform: 'uppercase',
                                            letterSpacing: '1.5px',
                                            fontWeight: '800'
                                        }}>
                                            {msg.sender === 'user' ? 'Candidate' : 'AI Interviewer'}
                                        </div>
                                        <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6', fontSize: '0.95rem' }}>
                                            {msg.text}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div style={{ textAlign: 'left', color: 'var(--primary)', fontStyle: 'italic', margin: '10px', fontSize: '0.9rem' }}>
                                    AI is analyzing and responding...
                                </div>
                            )}
                            <div ref={chatEndRef} />
                        </div>
                        {interviewMode === "voice" && !interviewEnded && (
                            <div style={{
                                marginBottom: '20px',
                                padding: '20px',
                                border: '1px solid var(--border)',
                                borderRadius: '12px',
                                textAlign: 'center'
                            }}>
                                <h3 style={{ marginBottom: '15px' }}>
                                    🎙️ Voice Response
                                </h3>

                                <p style={{
                                    color: 'var(--text-muted)',
                                    marginBottom: '15px'
                                }}>
                                    Record your answer, then Murf Finch-Indic will transcribe it for you to review.
                                </p>

                                <div style={{
                                    display: 'flex',
                                    justifyContent: 'center',
                                    gap: '12px',
                                    flexWrap: 'wrap'
                                }}>
                                    {!isListening ? (
                                        <button
                                            type="button"
                                            className="pill-button"
                                            onClick={startListening}
                                            disabled={!voiceSupported || voiceLoading || microphoneStarting || interviewEnded}
                                        >
                                            🎙️ START RECORDING
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            className="pill-button"
                                            onClick={stopListening}
                                            style={{ background: '#e74c3c', color: 'white' }}
                                        >
                                            ⏹ STOP RECORDING
                                        </button>
                                    )}
                                </div>

                                {microphoneStarting && (
                                    <p style={{ color: 'var(--text-muted)', marginTop: '15px' }}>
                                        Requesting microphone access...
                                    </p>
                                )}

                                {isListening && (
                                    <p style={{ color: '#e74c3c', marginTop: '15px' }}>
                                        Listening... Speak now.
                                    </p>
                                )}

                                {transcribing && (
                                    <p style={{ color: 'var(--text-muted)', marginTop: '15px' }}>
                                        Transcribing your answer with Murf Finch-Indic...
                                    </p>
                                )}

                                {!voiceSupported && (
                                    <p role="alert" style={{ color: '#e74c3c', marginTop: '15px' }}>
                                        Microphone recording is not supported in this browser.
                                    </p>
                                )}

                                {voiceError && (
                                    <p role="alert" style={{ color: '#e74c3c', marginTop: '15px' }}>
                                        {voiceError}
                                    </p>
                                )}

                                <textarea
                                    className="input-field"
                                    value={voiceTranscript}
                                    onChange={e => setVoiceTranscript(e.target.value)}
                                    placeholder="Your recognized speech will appear here..."
                                    rows={4}
                                    style={{
                                        width: '100%',
                                        marginTop: '20px',
                                        resize: 'vertical'
                                    }}
                                />

                                <button
                                    type="button"
                                    className="pill-button"
                                    onClick={handleVoiceSubmit}
                                    disabled={!voiceTranscript.trim() || voiceLoading || isListening}
                                    style={{ marginTop: '15px' }}
                                >
                                    {transcribing ? "TRANSCRIBING..." : voiceLoading ? "PROCESSING..." : "SUBMIT ANSWER"}
                                </button>
                            </div>
                        )}
                        {!interviewEnded && interviewMode === "text" && (
                        <form onSubmit={handleSend} style={{ display: 'flex', gap: '15px' }}>
                            <input
                                type="text"
                                className="input-field"
                                placeholder="Type your answer professionally..."
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                disabled={loading}
                                autoFocus
                                style={{ flex: 1 }}
                            />
                            <button
                                type="submit"
                                className="pill-button"
                                disabled={loading || !input.trim()}
                                style={{ minWidth: '120px' }}
                            >
                                SEND
                            </button>
                        </form>
                        )}
                    </div>
                )
            }
            {/* END SESSION MODAL */}
            <EndSessionModal />
        </div >
    );
};

export default InterviewPrep;

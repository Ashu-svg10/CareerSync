import axios from 'axios';

// Point to your Backend URL (Use Env Var for Vercel/Render)
const API_URL = import.meta.env.VITE_API_URL ||
    `http://${window.location.hostname}:8000/api/v1`;
// --- RESUME ANALYZER APIs ---
export const analyzeResume = async (file, jobRole) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("job_role", jobRole);

    const response = await axios.post(`${API_URL}/resume/analyze`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
    return response.data;
};

// --- INTERVIEW APIS ---

export const startInterview = async (email, jobRole, difficulty, resumeFile) => {
    const formData = new FormData();
    formData.append("user_email", email);
    formData.append("job_role", jobRole);
    formData.append("difficulty", difficulty);
    formData.append("file", resumeFile);

    const response = await axios.post(`${API_URL}/interview/start`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
    return response.data; // Returns { session_id, message }
};

export const sendChatMessage = async (sessionId, userAnswer) => {
    const response = await axios.post(`${API_URL}/interview/chat`, {
        session_id: sessionId,
        user_answer: userAnswer
    });
    return response.data; // Returns { message } (The AI's reply)
};

export const endInterview = async (sessionId) => {
    const response = await axios.post(`${API_URL}/interview/end/${sessionId}`);
    return response.data; // Returns { report, transcript }
};

export const transcribeVoiceAnswer = async (sessionId, audio) => {
    const formData = new FormData();
    formData.append("file", audio, "voice-answer.wav");

    const response = await axios.post(
        `${API_URL}/interview/voice/transcribe/${sessionId}`,
        formData
    );
    return response.data.transcript;
};

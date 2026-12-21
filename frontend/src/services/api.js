import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'careerview_auth_token';

// Point to your Backend URL (Use Env Var for Vercel/Render)
export const API_URL = import.meta.env.VITE_API_URL ||
    `http://${window.location.hostname}:8000/api/v1`;

export const getVoiceWebSocketUrl = (sessionId, token) => {
    const httpBase = API_URL.replace(/\/+$/, '');
    const wsBase = httpBase.replace(/^http/i, 'ws');
    const encodedToken = encodeURIComponent(token || '');
    return `${wsBase}/interview/voice/${sessionId}?token=${encodedToken}`;
};

let onUnauthorizedHandler = null;
export const setUnauthorizedHandler = (handler) => {
    onUnauthorizedHandler = handler;
};

export const apiClient = axios.create({
    baseURL: API_URL,
});

apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error.response?.status;
        const url = error.config?.url || '';
        const isAuthCredentialEndpoint =
            url.includes('/auth/login') ||
            url.includes('/auth/register') ||
            url.includes('/auth/google');

        if (status === 401 && !isAuthCredentialEndpoint && onUnauthorizedHandler) {
            onUnauthorizedHandler();
        }
        return Promise.reject(error);
    }
);

// --- AUTH APIs ---
export const getAuthConfig = async () => {
    const response = await apiClient.get('/auth/config');
    return response.data;
};

export const registerAccount = async (fullName, email, password) => {
    const response = await apiClient.post('/auth/register', {
        full_name: fullName,
        email,
        password,
    });
    return response.data;
};

export const loginWithPassword = async (email, password) => {
    const response = await apiClient.post('/auth/login', {
        email,
        password,
    });
    return response.data;
};

export const loginWithGoogleCredential = async (credential) => {
    const response = await apiClient.post('/auth/google', {
        credential,
    });
    return response.data;
};

export const fetchCurrentUser = async () => {
    const response = await apiClient.get('/auth/me');
    return response.data;
};

// --- BILLING APIs ---
export const fetchBillingUsage = async () => {
    const response = await apiClient.get('/billing/usage');
    return response.data;
};

export const createBillingOrder = async () => {
    const response = await apiClient.post('/billing/orders');
    return response.data;
};

export const verifyBillingPayment = async (payment) => {
    const response = await apiClient.post('/billing/verify', payment);
    return response.data;
};

// --- RESUME ANALYZER APIs ---
export const analyzeResume = async (file, jobRole) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('job_role', jobRole);

    const response = await apiClient.post('/resume/analyze', formData, {
        headers: {
            'Content-Type': 'multipart/form-data',
        },
    });
    return response.data;
};

// --- INTERVIEW APIS ---
export const startInterview = async (email, jobRole, difficulty, resumeFile) => {
    const formData = new FormData();
    formData.append('user_email', email || '');
    formData.append('job_role', jobRole);
    formData.append('difficulty', difficulty);
    formData.append('file', resumeFile);

    const response = await apiClient.post('/interview/start', formData, {
        headers: {
            'Content-Type': 'multipart/form-data',
        },
    });
    return response.data; // Returns { session_id, message }
};

export const sendChatMessage = async (sessionId, userAnswer) => {
    const response = await apiClient.post('/interview/chat', {
        session_id: sessionId,
        user_answer: userAnswer,
    });
    return response.data; // Returns { message } (The AI's reply)
};

export const endInterview = async (sessionId) => {
    const response = await apiClient.post(`/interview/end/${sessionId}`);
    return response.data; // Returns { report, transcript }
};

export const transcribeVoiceAnswer = async (sessionId, audio) => {
    const formData = new FormData();
    formData.append('file', audio, 'voice-answer.wav');

    const response = await apiClient.post(
        `/interview/voice/transcribe/${sessionId}`,
        formData
    );
    return response.data.transcript;
};

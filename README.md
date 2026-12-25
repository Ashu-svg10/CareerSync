# CareerSync (CareerView.AI): AI-Powered Career Assistant

> **Optimize your resume and prepare for interviews with AI-powered assistance.**

CareerSync, presented in the app as **CareerView.AI**, is a full-stack AI-powered career assistant designed to simplify resume analysis and interview preparation. It combines Google's **Gemini LLM** with an interactive AI mock interviewer supporting both text and voice communication.

The platform helps candidates improve their resumes and practice technical interviews in a realistic environment.

---

## Features

### 1. AI Resume Analyzer
- **ATS Scoring:** Upload a PDF resume and evaluate its compatibility with a target job role or job description.
- **Detailed Feedback:** Receive AI-generated suggestions about missing keywords, formatting issues, and areas for improvement.
- **Resume Insights:** Identify strengths and weaknesses to improve your chances of passing applicant tracking systems.

### 2. AI Mock Interviewer
- **AI-Powered Interviewer:** Interact with an AI interviewer named Aria, powered by Google's Gemini LLM.
- **Resume-Informed Questions:** Upload a PDF resume so questions can cover its skills, tools, projects, and experience alongside your selected role and difficulty.
- **Text Interview Mode:** Practice interviews through a conversational text-based interface.
- **Voice Interview Mode:** Communicate with the AI interviewer using your microphone.
- **Speech Recognition:** Transcribes recorded answers with Murf Finch-Indic.
- **AI Voice Responses:** Uses Murf AI Text-to-Speech to generate spoken responses from the interviewer.
- **Real-Time Communication:** Uses FastAPI WebSockets to exchange interview messages.
- **Session History:** Stores interview conversations and extracted resume text in PostgreSQL for session context.
- **Final Interview Report:** On ending an interview, sends the saved transcript to Gemini in a separate call and displays a comprehensive assessment.

---

## Tech Stack

### Frontend
- **React.js:** Component-based frontend development.
- **Vite:** Fast frontend development and build tooling.
- **React Router:** Navigation between application modules.
- **Axios:** HTTP communication with backend APIs.
- **WebSocket API:** Real-time communication for voice interviews.
- **Microphone recording:** Captures WAV audio in the browser for backend transcription.
- **HTML, CSS, JavaScript:** Responsive user interface and application logic.

### Backend
- **Python:** Core backend programming language.
- **FastAPI:** High-performance backend API framework.
- **SQLAlchemy:** Database ORM for managing application data.
- **LangChain:** Integration and orchestration of LLM interactions.
- **Google Gemini:** Generates resume insights and AI interview responses.
- **Murf AI:** Converts AI interviewer responses into speech.
- **FastAPI WebSockets:** Enables real-time voice interview communication.
- **PostgreSQL:** Stores interview sessions, conversation history, and application data.
- **PyMuPDF:** Extracts text from uploaded PDF resumes.

---

## Getting Started

Follow these instructions to run CareerView locally.

### Prerequisites
- Python 3.10+ (use a Python version compatible with the installed dependencies).
- Node.js and npm.
- Access to a PostgreSQL database.
- Google Gemini API key.
- Murf API key for voice interview functionality.

### 1. Clone the Repository

```bash
git clone https://github.com/adityaprasadsahu-aps/CareerSync.git
cd CareerSync
```

### 2. Backend Setup

Create a virtual environment in the project root:

**Windows:**
```powershell
python -m venv venv
venv\Scripts\activate
```

**macOS/Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

Navigate to the backend directory:

```bash
cd backend
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

### 3. Environment Variables

Create a `.env` file inside the `backend` directory.

Add the following configuration, replacing the placeholders with your own credentials:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# AI
GOOGLE_API_KEY=your_google_api_key

# Murf AI voice
MURF_API_KEY=your_murf_api_key
MURF_VOICE_ID=Natalie
MURF_LOCALE=en-US

# Authentication & Google Sign-In
JWT_SECRET_KEY=your_long_random_jwt_secret
ACCESS_TOKEN_EXPIRE_MINUTES=1440
GOOGLE_CLIENT_ID=your_google_oauth_web_client_id.apps.googleusercontent.com
CORS_ORIGINS=http://localhost:5173

# Email delivery (disabled by default)
EMAIL_ENABLED=false
EMAILJS_SERVICE_ID=
EMAILJS_TEMPLATE_ID=
EMAILJS_PUBLIC_KEY=
EMAILJS_PRIVATE_KEY=

# Razorpay payments (use test keys for local development)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

**Important:** Never commit your `.env` file or expose your API keys publicly.

The backend requires `DATABASE_URL` and `GOOGLE_API_KEY`. Murf credentials are required for voice transcription and speech generation. EmailJS credentials are only needed when `EMAIL_ENABLED=true`. Razorpay credentials enable checkout; use your test-mode API keys until you are ready to accept live payments.

### Razorpay package

Signed-in users get **2 free uses total**, shared between resume analyses and interview starts. After those are used, the one-time **₹40** package adds **10 interview starts and 5 resume analyses**. The backend enforces usage and verifies payment signatures and captured payment details before granting credits.

Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `backend/.env`. For reliable credit fulfillment when a user closes checkout before returning to the app, configure a Razorpay webhook for the `payment.captured` event at:

```text
https://your-domain/api/v1/billing/webhook
```

Set the webhook's signing secret as `RAZORPAY_WEBHOOK_SECRET`. The webhook is optional for local checkout testing; the signed checkout response is verified directly with Razorpay.

### 4. Run the Backend

From the `backend` directory:

```bash
uvicorn app.main:app --reload
```

The backend API will be available at:

`http://127.0.0.1:8000`

FastAPI interactive API documentation:

`http://127.0.0.1:8000/docs`

### 5. Frontend Setup

Open a separate terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The frontend will be available at:

`http://localhost:5173`

To use a backend URL other than the automatic `http://<host>:8000/api/v1` fallback, create `frontend/.env.local`:

```env
VITE_API_URL=http://localhost:8000/api/v1
VITE_EMAILJS_SERVICE_ID=your_emailjs_service_id
VITE_EMAILJS_TEMPLATE_ID=your_emailjs_template_id
VITE_EMAILJS_PUBLIC_KEY=your_emailjs_public_key
```

---

## Voice Interview Architecture

The voice interview feature combines speech recognition, real-time communication, AI response generation, and speech synthesis.

1. The candidate speaks through their microphone.
2. The browser captures the microphone input as WAV audio.
3. The backend transcribes the recording with Murf Finch-Indic and returns the transcript for review.
4. The frontend sends the candidate's confirmed answer through a WebSocket connection.
5. FastAPI receives the answer and passes the conversation history to Gemini through LangChain.
6. Gemini generates the interviewer's next response.
7. The conversation is saved in PostgreSQL.
8. Murf AI converts the generated response into speech.
9. The frontend receives the response and audio URL and plays the interviewer's voice.
10. When the candidate ends the interview, the backend sends the complete saved transcript to Gemini in a separate call and returns a final feedback report.

This architecture allows candidates to interact with the AI interviewer through both text and voice.

---

## Project Structure

```text
CareerSync/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       └── endpoints/
│   │   │           ├── resume.py
│   │   │           ├── interview.py
│   │   │           └── voice_interview.py
│   │   ├── core/
│   │   ├── models/
│   │   ├── services/
│   │   │   ├── interview_service.py
│   │   │   └── voice_service.py
│   │   └── main.py
│   ├── requirements.txt
│   └── .env
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── InterviewPrep.jsx
│   │   │   └── ResumeAnalyzer.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   └── App.jsx
│   └── package.json
│
└── README.md
```

---

## Future Enhancements

- Advanced interview performance analytics.
- Personalized interview feedback and improvement recommendations.
- More natural voice interactions and expanded browser compatibility.
- Deployment with secure HTTPS and WebSocket support.

---

## Contributing

Contributions are welcome! Feel free to fork the repository, create a feature branch, and submit a pull request.

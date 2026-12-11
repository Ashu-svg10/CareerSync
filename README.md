# CareerSync: AI-Powered Career Assistant

> **Optimize your resume, discover relevant job opportunities, and prepare for interviews with AI-powered assistance.**

CareerSync is a full-stack AI-powered career assistant designed to simplify the job search and interview preparation process. It combines Google's **Gemini LLM**, intelligent resume analysis, real-time job discovery, and an interactive AI mock interviewer with both text and voice-based communication.

The platform helps candidates improve their resumes, explore relevant opportunities, and practice technical interviews in a realistic environment.

---

## Features

### 1. AI Resume Analyzer
- **ATS Scoring:** Upload a PDF resume and evaluate its compatibility with a target job role or job description.
- **Detailed Feedback:** Receive AI-generated suggestions about missing keywords, formatting issues, and areas for improvement.
- **Resume Insights:** Identify strengths and weaknesses to improve your chances of passing applicant tracking systems.
- **Email Reports:** Send resume analysis results directly to your email.

### 2. Smart Job Search
- **Manual Job Search:** Search for job opportunities based on role, location, and experience.
- **Advanced Time Filters:** Filter opportunities by posting date, including the past 24 hours, week, and month.
- **Google Jobs Integration:** Uses SerpAPI to retrieve real-time job listings.
- **Rich Job Details:** Explore available job information, including salaries, job types, and direct application links.

### 3. AI Mock Interviewer
- **AI-Powered Interviewer:** Interact with an AI interviewer named Aria, powered by Google's Gemini LLM.
- **Context-Aware Questions:** Interview questions and responses are generated according to the selected job role and difficulty level.
- **Text Interview Mode:** Practice interviews through a conversational text-based interface.
- **Voice Interview Mode:** Communicate with the AI interviewer using your microphone.
- **Speech Recognition:** Converts spoken answers into text using the browser's Web Speech API.
- **AI Voice Responses:** Uses Murf AI Text-to-Speech to generate spoken responses from the interviewer.
- **Real-Time Communication:** Uses FastAPI WebSockets to exchange interview messages.
- **Session History:** Stores interview conversations in PostgreSQL so candidates can review previous sessions.

---

## Tech Stack

### Frontend
- **React.js:** Component-based frontend development.
- **Vite:** Fast frontend development and build tooling.
- **React Router:** Navigation between application modules.
- **Axios:** HTTP communication with backend APIs.
- **WebSocket API:** Real-time communication for voice interviews.
- **Web Speech API:** Browser-based speech recognition.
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
- **FastAPI-Mail:** Handles automated email notifications.
- **SerpAPI:** Retrieves job listings through Google Jobs integration.

---

## Getting Started

Follow these instructions to run CareerSync locally.

### Prerequisites
- Python 3.10+ (use a Python version compatible with the installed dependencies).
- Node.js and npm.
- Access to a PostgreSQL database.
- Google Gemini API key.
- SerpAPI key.
- Murf API key for voice interview functionality.
- Email account with an application password for email functionality.

### 1. Clone the Repository

```bash
git clone https://github.com/Ashu-svg10/CareerSync.git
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
DATABASE_URL=postgresql://user:password@localhost/dbname

# AI & Search
GOOGLE_API_KEY=your_google_api_key
SERPAPI_KEY=your_serpapi_key

# Murf AI Voice
MURF_API_KEY=your_murf_api_key
MURF_VOICE_ID=en-US-natalie
MURF_LOCALE=en-US

# Email Service
MAIL_USERNAME=your_email
MAIL_PASSWORD=your_app_password
MAIL_FROM=your_email
MAIL_PORT=587
MAIL_SERVER=smtp.gmail.com
```

**Important:** Never commit your `.env` file or expose your API keys publicly.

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

---

## Voice Interview Architecture

The voice interview feature combines speech recognition, real-time communication, AI response generation, and speech synthesis.

1. The candidate speaks through their microphone.
2. The browser's Web Speech API converts the speech into text.
3. The frontend sends the recognized answer through a WebSocket connection.
4. FastAPI receives the answer and passes the conversation history to Gemini through LangChain.
5. Gemini generates the interviewer's next response.
6. The conversation is saved in PostgreSQL.
7. Murf AI converts the generated response into speech.
8. The frontend receives the response and audio URL and plays the interviewer's voice.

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
│   │   │           ├── jobs.py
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
│   │   │   └── InterviewPrep.jsx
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
- Resume-to-job matching improvements.
- More natural voice interactions and expanded browser compatibility.
- Deployment with secure HTTPS and WebSocket support.

---

## Contributing

Contributions are welcome! Feel free to fork the repository, create a feature branch, and submit a pull request.


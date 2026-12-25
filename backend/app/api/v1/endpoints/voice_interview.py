import asyncio
import logging
from app.services.voice_service import generate_speech, transcribe_audio
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.api.deps import get_current_user, get_user_from_token
from app.core.config import settings
from app.core.database import SessionLocal, get_db
from app.models.interview import InterviewSession
from app.models.user import User
from app.services.interview_service import generate_interview_response

router = APIRouter()
logger = logging.getLogger(__name__)
MAX_TRANSCRIPTION_UPLOAD_SIZE = 50 * 1024 * 1024


@router.post("/voice/transcribe/{session_id}")
async def transcribe_voice_answer(
    session_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not settings.MURF_API_KEY.strip():
        raise HTTPException(
            status_code=503,
            detail="Voice transcription is not configured. Set MURF_API_KEY on the backend."
        )

    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.id == session_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    if session.user_email != current_user.email:
        raise HTTPException(status_code=403, detail="You do not have access to this interview session.")

    audio = await file.read(MAX_TRANSCRIPTION_UPLOAD_SIZE + 1)
    if len(audio) > MAX_TRANSCRIPTION_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail="Audio recordings must be 50 MB or smaller.")
    if len(audio) <= 44 or audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
        raise HTTPException(status_code=400, detail="A valid WAV audio recording is required.")

    try:
        transcript = await asyncio.to_thread(transcribe_audio, audio)
    except Exception as exc:
        logger.exception("Murf Finch-Indic transcription failed for interview session %s", session_id)
        raise HTTPException(
            status_code=502,
            detail="Murf Finch-Indic transcription failed. Please try recording again."
        ) from exc

    transcript = (transcript or "").strip()
    if not transcript:
        raise HTTPException(
            status_code=422,
            detail="No speech was detected. Try again and speak after recording starts."
        )

    return {"transcript": transcript}


@router.websocket("/voice/{session_id}")
async def voice_interview(websocket: WebSocket, session_id: int):
    token = websocket.query_params.get("token")
    auth_db = SessionLocal()
    try:
        current_user = get_user_from_token(token, auth_db)
        if not current_user:
            await websocket.close(code=1008, reason="Authentication required.")
            return

        session = (
            auth_db.query(InterviewSession)
            .filter(InterviewSession.id == session_id)
            .first()
        )
        if not session or session.user_email != current_user.email:
            await websocket.close(code=1008, reason="Unauthorized interview session.")
            return
    finally:
        auth_db.close()

    await websocket.accept()
        # Generate speech for the first interview question
    db = SessionLocal()

    try:
        session = (
            db.query(InterviewSession)
            .filter(InterviewSession.id == session_id)
            .first()
        )

        if session and session.history:
            latest_ai = next(
                (
                    msg for msg in reversed(session.history)
                    if msg["role"] == "ai"
                ),
                None
            )

            if latest_ai:
                audio_url = await asyncio.to_thread(
                    generate_speech,
                    latest_ai["content"]
                )

                await websocket.send_json({
                    "type": "initial_audio",
                    "audio_url": audio_url
                })

    except Exception as e:
        print(f"Initial voice generation error: {str(e)}")

    finally:
        db.close()

    try:
        while True:

            # Receive the participant's transcribed answer
            data = await websocket.receive_json()

            if data.get("type") == "end":
                await websocket.send_json({
                    "type": "session_ended",
                    "message": "Interview ended."
                })
                break

            user_answer = data.get("content", "").strip()

            if not user_answer:
                await websocket.send_json({
                    "type": "error",
                    "message": "Answer cannot be empty."
                })
                continue

            db = SessionLocal()

            try:
                # Retrieve the existing interview session
                session = (
                    db.query(InterviewSession)
                    .filter(InterviewSession.id == session_id)
                    .first()
                )

                if not session:
                    await websocket.send_json({
                        "type": "error",
                        "message": "Interview session not found."
                    })
                    break

                # Add the participant's answer to history
                current_history = list(session.history or [])

                current_history.append({
                    "role": "user",
                    "content": user_answer
                })

                # Generate Aria's next response using Gemini
                ai_response = await generate_interview_response(
                    current_history,
                    session.job_role,
                    session.difficulty,
                    resume_text=session.resume_text or ""
                )

                # Save Aria's response
                current_history.append({
                    "role": "ai",
                    "content": ai_response
                })

                session.history = current_history
                flag_modified(session, "history")

                db.commit()

                # Send the response to the frontend
                # Generate speech without blocking the asynchronous WebSocket
                try:
                    audio_url = await asyncio.to_thread(
                        generate_speech,
                        ai_response
                    )
                except Exception as tts_error:
                    print(f"Murf TTS error: {str(tts_error)}")
                    audio_url = None

                # Send both text and audio URL to the frontend
                await websocket.send_json({
                    "type": "interviewer_response",
                    "content": ai_response,
                    "audio_url": audio_url
                })

            except Exception as e:
                db.rollback()

                await websocket.send_json({
                    "type": "error",
                    "message": "Unable to process your answer."
                })

                print(f"Voice interview error: {str(e)}")

            finally:
                db.close()

    except WebSocketDisconnect:
        print(f"Voice interview disconnected: session {session_id}")

    finally:
        print(f"Voice interview connection closed: session {session_id}")

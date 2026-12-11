import asyncio
from app.services.voice_service import generate_speech
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import SessionLocal
from app.models.interview import InterviewSession
from app.services.interview_service import generate_interview_response

router = APIRouter()


@router.websocket("/voice/{session_id}")
async def voice_interview(websocket: WebSocket, session_id: int):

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

            # Receive the candidate's transcribed answer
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

                # Add candidate's answer to history
                current_history = list(session.history or [])

                current_history.append({
                    "role": "user",
                    "content": user_answer
                })

                # Generate Aria's next response using Gemini
                ai_response = await generate_interview_response(
                    current_history,
                    session.job_role,
                    session.difficulty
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

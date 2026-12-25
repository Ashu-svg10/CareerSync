from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.interview import InterviewSession
from app.models.user import User
from app.services.interview_service import generate_interview_response
from app.services.resume_service import extract_text_from_pdf
from app.services.billing_service import refund_usage, reserve_usage
from pydantic import BaseModel

router = APIRouter()

# --- Schemas ---
class ChatRequest(BaseModel):
    session_id: int
    user_answer: str

# --- Endpoints ---

@router.post("/start")
async def start_interview(
    user_email: str = Form(""),
    job_role: str = Form(...),
    difficulty: str = Form("Medium"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Creates an interview session using the participant's uploaded resume.
    """
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")

    try:
        resume_text = await extract_text_from_pdf(await file.read())
    except Exception as e:
        print(f"ERROR extracting interview resume: {str(e)}")
        raise HTTPException(
            status_code=400,
            detail="Could not read the uploaded PDF resume."
        ) from e

    if not resume_text.strip():
        raise HTTPException(
            status_code=400,
            detail="Could not extract readable text from the PDF resume."
        )

    reservation = reserve_usage(db, current_user.id, "interview")

    try:
        # Create empty session
        new_session = InterviewSession(
            user_email=current_user.email,
            job_role=job_role,
            difficulty=difficulty,
            resume_text=resume_text,
            history=[]
        )
        db.add(new_session)
        db.commit()
        db.refresh(new_session)

        # Generate first question (History is empty)
        try:
            ai_response = await generate_interview_response(
                [],
                job_role,
                difficulty,
                resume_text=resume_text
            )
        except Exception as ai_err:
            print(f"ERROR: AI Generation Failed: {str(ai_err)}")
            raise HTTPException(status_code=500, detail=f"AI Agent failed: {str(ai_err)}")
        
        # Update History
        new_history = [{"role": "ai", "content": ai_response}]
        new_session.history = new_history
        
        # Use flag_modified so SQLAlchemy knows the JSON changed
        from sqlalchemy.orm.attributes import flag_modified
        flag_modified(new_session, "history")
        
        db.commit()

        return {"session_id": new_session.id, "message": ai_response}
    except Exception as e:
        refund_usage(db, current_user.id, reservation)
        print(f"ERROR starting interview: {str(e)}")
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat")
async def chat_interview(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    User sends an answer -> AI evaluates -> AI asks next Q.
    """
    # 1. Get Session
    session = db.query(InterviewSession).filter(InterviewSession.id == request.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.user_email != current_user.email:
        raise HTTPException(status_code=403, detail="You do not have access to this interview session.")

    # 2. Append User Answer to History
    current_history = list(session.history) # Copy list
    current_history.append({"role": "user", "content": request.user_answer})
    
    # 3. Generate AI Response
    ai_response_text = await generate_interview_response(
        current_history, 
        session.job_role, 
        session.difficulty,
        resume_text=session.resume_text or ""
    )
    
    # 4. Append AI Response to History
    current_history.append({"role": "ai", "content": ai_response_text})
    
    # 5. Save to DB
    session.history = current_history
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(session, "history")
    
    db.commit()

    return {"message": ai_response_text}


@router.post("/end/{session_id}")
async def end_interview(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Generate a final report from the complete saved interview transcript."""
    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.id == session_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.user_email != current_user.email:
        raise HTTPException(status_code=403, detail="You do not have access to this interview session.")

    transcript = list(session.history or [])
    if not transcript:
        raise HTTPException(
            status_code=400,
            detail="Cannot generate a report for an empty interview."
        )

    try:
        report = await generate_interview_response(
            transcript,
            session.job_role,
            session.difficulty,
            interview_ended=True,
            resume_text=session.resume_text or ""
        )
    except Exception as e:
        print(f"ERROR generating final interview report: {str(e)}")
        raise HTTPException(
            status_code=502,
            detail="The final interview report could not be generated. Please try again."
        ) from e

    return {"report": report, "transcript": transcript}


@router.get("/history/{session_id}")
def get_history(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.user_email != current_user.email:
        raise HTTPException(status_code=403, detail="You do not have access to this interview session.")
    return session.history

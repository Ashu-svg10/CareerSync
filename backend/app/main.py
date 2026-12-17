from fastapi import FastAPI, HTTPException
from app.core.config import settings
from app.core.database import engine, Base
from app.api.v1.endpoints import resume, interview, voice_interview
from app.models.interview import InterviewSession  # Ensure interview model is registered
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

# Create Tables with Error Handling
try:
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        connection.execute(text(
            "ALTER TABLE interview_sessions "
            "ADD COLUMN IF NOT EXISTS resume_text TEXT"
        ))
except Exception as e:
    print(f"❌ Database Connection Error: {e}")
    if "Network is unreachable" in str(e):
        print("\n⚠️  RENDER/SUPABASE CONFIGURATION ISSUE DETECTED ⚠️")
        print("It appears you are connecting to Supabase via IPv6, which Render does not fully support.")
        print("👉 SOLUTION: Update your DATABASE_URL in Render to use the 'Connection Pooler' string.")
        print("   Shape: postgresql://[user]:[pass]@[aws-region].pooler.supabase.com:6543/[db]")
        print("   Find it in: Supabase Dashboard > Project Settings > Database > Connection String > Pooler\n")
    raise e

app = FastAPI(title="CareerView API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify the frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(resume.router, prefix="/api/v1/resume", tags=["Resume"])
app.include_router(interview.router, prefix="/api/v1/interview", tags=["Interview"])
app.include_router(voice_interview.router, prefix="/api/v1/interview", tags=["Voice Interview"])

@app.get("/")
def root():
    return {"message": "CareerView Backend Running 🚀"}

@app.get("/test-email")
async def test_email_endpoint():
    if not settings.EMAIL_ENABLED:
        raise HTTPException(
            status_code=503,
            detail="Email delivery is disabled."
        )

    try:
        from app.services.email_service import test_resend_connection
        result = await test_resend_connection()
        if result and result.get("id"):
            return {"status": "success", "message": "Test email sent via Resend!", "resend_id": result.get("id")}
        return {"status": "error", "message": "Failed to send test email. Check if RESEND_API_KEY is set."}
    except Exception as e:
        print(f"Test Email Failed: {str(e)}")
        return {"status": "error", "message": str(e)}
from fastapi import Depends, FastAPI, HTTPException
from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import engine, Base
from app.api.v1.endpoints import auth, billing, resume, interview, voice_interview
from app.models.interview import InterviewSession  # Ensure interview model is registered
from app.models.resume import ResumeAnalysis  # Ensure resume model is registered
from app.models.user import User  # Ensure user model is registered
from app.models.billing import BillingAccount, PaymentOrder  # Ensure billing models are registered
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

app = FastAPI(title="CareerPrep.AI API")

# Configure CORS
cors_origins = [
    origin.strip()
    for origin in (settings.CORS_ORIGINS or "").split(",")
    if origin.strip()
] or ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(billing.router, prefix="/api/v1/billing", tags=["Billing"])
app.include_router(resume.router, prefix="/api/v1/resume", tags=["Resume"])
app.include_router(interview.router, prefix="/api/v1/interview", tags=["Interview"])
app.include_router(voice_interview.router, prefix="/api/v1/interview", tags=["Voice Interview"])

@app.get("/")
def root():
    return {"message": "CareerPrep.AI Backend Running"}

@app.get("/test-email")
async def test_email_endpoint(current_user: User = Depends(get_current_user)):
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
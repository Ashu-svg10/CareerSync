from pathlib import Path
from pydantic_settings import BaseSettings

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    PROJECT_NAME: str = "CareerPrep.AI"
    
    # Secrets from .env
    DATABASE_URL: str
    GOOGLE_API_KEY: str
    
    # Email Config
    EMAIL_ENABLED: bool = False
    MAIL_USERNAME: str = ""
    MAIL_PASSWORD: str = ""
    MAIL_FROM: str = ""
    MAIL_PORT: int = 587
    MAIL_SERVER: str = "smtp.gmail.com"
    RESEND_API_KEY: str = ""
    BREVO_API_KEY: str = ""
    
    # EmailJS Config (New)
    EMAILJS_SERVICE_ID: str = ""
    EMAILJS_TEMPLATE_ID: str = ""
    EMAILJS_PUBLIC_KEY: str = ""
    EMAILJS_PRIVATE_KEY: str = ""
    
    # Murf Config
    MURF_API_KEY: str = ""
    MURF_VOICE_ID: str = "Natalie"
    MURF_LOCALE: str = "en-US"

    # Authentication Config
    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    GOOGLE_CLIENT_ID: str = ""
    CORS_ORIGINS: str = ""

    # Razorpay payments
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    RAZORPAY_MOCK_MODE: bool = False

    class Config:
        env_file = ".env"
        env_file = (str(_ROOT_DIR / ".env"), str(_BACKEND_DIR / ".env"))
        extra = "ignore" 

settings = Settings()
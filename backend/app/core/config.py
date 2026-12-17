from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "CareerView"
    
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

    class Config:
        env_file = ".env"
        extra = "ignore" 

settings = Settings()
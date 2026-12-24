from murf import Murf
from app.core.config import settings

client = Murf(api_key=settings.MURF_API_KEY)

response = client.text_to_speech.generate(
    text="Hello! I am Aria, your AI technical interviewer. Welcome to CareerPrep.AI. Let's begin your interview.",
    voice_id=settings.MURF_VOICE_ID,
    locale=settings.MURF_LOCALE,
    model_version="GEN3"
)

print("Audio generation response:")
print(response)


from murf import Murf
from app.core.config import settings

client = Murf(api_key=settings.MURF_API_KEY)


def generate_speech(text: str):
    response = client.text_to_speech.generate(
        text=text,
        voice_id=settings.MURF_VOICE_ID,
        locale=settings.MURF_LOCALE,
        model_version="GEN2",
        style="Conversational"
    )

    return response.audio_file

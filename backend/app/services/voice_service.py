
from murf import Murf
from murf.region import MurfRegion
from app.core.config import settings

client = Murf(api_key=settings.MURF_API_KEY)
stt_client = Murf(api_key=settings.MURF_API_KEY, region=MurfRegion.IN)


def generate_speech(text: str):
    response = client.text_to_speech.generate(
        text=text,
        voice_id=settings.MURF_VOICE_ID,
        locale=settings.MURF_LOCALE,
        model_version="GEN3",
        style="Conversational"
    )

    return response.audio_file


def transcribe_audio(audio: bytes) -> str:
    response = stt_client.speech_to_text.create_transcription(
        file=("voice-answer.wav", audio, "audio/wav"),
        model="finch_indic_1.0",
        language_code="auto",
        timestamps_granularity="none"
    )
    return response.text

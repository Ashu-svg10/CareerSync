import asyncio
from app.services.interview_service import llm

async def main():
    try:
        response = await asyncio.wait_for(
            llm.ainvoke("Say hello"),
            timeout=20
        )
        print("SUCCESS:", response.content)
    except asyncio.TimeoutError:
        print("TIMEOUT: Gemini took more than 20 seconds.")
    except Exception as e:
        print("ERROR:", str(e))

asyncio.run(main())
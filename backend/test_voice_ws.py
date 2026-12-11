import asyncio
import json
import websockets

async def main():
    uri = "ws://127.0.0.1:8000/api/v1/interview/voice/2"

    async with websockets.connect(uri) as ws:
        await ws.send(json.dumps({
            "type": "answer",
            "content": "Python lists are mutable, whereas tuples are immutable."
        }))

        response = await ws.recv()
        print("Server response:", response)

        await ws.send(json.dumps({"type": "end"}))
        print("End response:", await ws.recv())

asyncio.run(main())
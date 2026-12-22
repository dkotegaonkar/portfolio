"""HTTP and WebSocket entry point for the Pipecat agent.

GET /           -> health check
WS  /ws/browser -> one conversation (same path and protocol as the NestJS
                   gateway, so the website only needs a new URL)

Run locally:  cd agent && uvicorn app:app --port 8080 --env-file ../backend/.env
"""

import os
import sys

from fastapi import FastAPI, WebSocket
from loguru import logger

from bot import run_bot

logger.remove()
logger.add(sys.stderr, level=os.getenv("LOG_LEVEL", "INFO"))

MAX_CONCURRENT = int(os.getenv("MAX_CONCURRENT_SESSIONS", 3))
app = FastAPI()
active = 0


def allowed_origins() -> list[str]:
    raw = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@app.get("/")
async def health():
    return {"status": "ok", "active": active}


@app.websocket("/ws/browser")
async def browser(websocket: WebSocket):
    global active
    # CORS does not apply to WebSockets, so the origin check has to be here.
    # Same-origin requests and non-browser clients omit the header.
    origin = websocket.headers.get("origin")
    if origin and origin not in allowed_origins():
        logger.warning(f"Rejected connection from origin {origin}")
        await websocket.close(code=1008)
        return

    await websocket.accept()
    if active >= MAX_CONCURRENT:
        await websocket.send_json({"type": "error", "message": "Too many active conversations"})
        await websocket.close(code=1013, reason="busy")
        return

    active += 1
    logger.info(f"Session opened ({active} active)")
    try:
        await run_bot(websocket)
    except Exception:
        logger.exception("Session crashed")
    finally:
        active -= 1
        logger.info(f"Session ended ({active} active)")

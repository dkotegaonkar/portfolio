"""HTTP and WebSocket entry point for the Pipecat agent.

GET  /           -> health check
WS   /ws/browser -> one conversation over a WebSocket (same path and protocol
                    as the NestJS gateway; what the live site uses)
POST /session    -> one conversation over WebRTC. Creates a private Daily
                    room, starts the agent in it, and streams back (as
                    server-sent events) the room URL and the visitor's token.
                    The response stays open for the whole conversation: that
                    keeps Cloud Run's CPU on for the agent, and a visitor who
                    goes away closes it, which ends the agent.

Run locally:  cd agent && uvicorn app:app --port 8080 --env-file ../backend/.env
"""

import asyncio
import json
import os
import sys
import time

import aiohttp
from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from loguru import logger

from bot import MAX_SESSION_SECONDS, run_bot, run_daily_bot

logger.remove()
logger.add(sys.stderr, level=os.getenv("LOG_LEVEL", "INFO"))

MAX_CONCURRENT = int(os.getenv("MAX_CONCURRENT_SESSIONS", 3))
active = 0


def allowed_origins() -> list[str]:
    raw = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


app = FastAPI()
app.add_middleware(
    CORSMiddleware, allow_origins=allowed_origins(), allow_methods=["POST"], allow_headers=["*"]
)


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


def sse(event: dict) -> str:
    return f"data: {json.dumps(event)}\n\n"


@app.post("/session")
async def session(request: Request):
    global active
    origin = request.headers.get("origin")
    if origin and origin not in allowed_origins():
        logger.warning(f"Rejected session from origin {origin}")
        return JSONResponse({"error": "forbidden"}, status_code=403)
    api_key = os.getenv("DAILY_API_KEY")
    if not api_key:
        return JSONResponse({"error": "WebRTC is not configured"}, status_code=503)
    if active >= MAX_CONCURRENT:
        return JSONResponse({"error": "Too many active conversations"}, status_code=503)

    from pipecat.transports.daily.utils import (
        DailyRESTHelper,
        DailyRoomParams,
        DailyRoomProperties,
    )

    active += 1
    expires = time.time() + MAX_SESSION_SECONDS + 120
    http = aiohttp.ClientSession()
    daily = DailyRESTHelper(daily_api_key=api_key, aiohttp_session=http)
    try:
        room = await daily.create_room(DailyRoomParams(
            privacy="private",
            properties=DailyRoomProperties(
                exp=expires, eject_at_room_exp=True, max_participants=2,
                enable_prejoin_ui=False, enable_chat=False, start_video_off=True,
            ),
        ))
        bot_token = await daily.get_token(room.url, expiry_time=MAX_SESSION_SECONDS + 120, owner=True)
        user_token = await daily.get_token(room.url, expiry_time=MAX_SESSION_SECONDS + 120, owner=False)
    except Exception:
        logger.exception("Could not create a Daily room")
        active -= 1
        await http.close()
        return JSONResponse({"error": "Could not start the conversation"}, status_code=503)

    logger.info(f"Session opened over WebRTC ({active} active), room {room.name}")

    async def stream():
        global active
        bot = asyncio.create_task(run_daily_bot(room.url, bot_token))
        try:
            yield sse({"type": "room", "url": room.url, "token": user_token})
            while not bot.done():
                done, _ = await asyncio.wait({bot}, timeout=15)
                if not done:
                    yield ": keep-alive\n\n"
            if bot.exception():
                logger.opt(exception=bot.exception()).error("Session crashed")
            yield sse({"type": "ended"})
        finally:
            if not bot.done():
                bot.cancel()
                try:
                    await bot
                except BaseException:
                    pass
            try:
                await daily.delete_room_by_name(room.name)
            except Exception as error:
                logger.warning(f"Could not delete room {room.name}: {error}")
            await http.close()
            active -= 1
            logger.info(f"Session ended ({active} active)")

    return StreamingResponse(
        stream(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

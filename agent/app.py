"""HTTP and WebSocket entry point for the Pipecat agent.

GET  /           -> health check
WS   /ws/browser -> one conversation over a WebSocket (same path and protocol
                    as the NestJS gateway; what the live site uses)
POST /session    -> one conversation over WebRTC through the Cloudflare
                    Realtime SFU (cf_transport.py). Streams server-sent events:
                    first {"type": "session", "id"}, then the agent's events
                    (preparing, ready, state, transcript, error, closed). The
                    response stays open for the whole conversation: that keeps
                    Cloud Run's CPU on for the agent, and a visitor who goes
                    away closes it, which ends the agent.
POST /rtc/{id}/publish          {sdp, mid}  -> {sdp}           visitor's mic
POST /rtc/{id}/subscribe                    -> {session, sdp}  agent's voice + face (an offer)
POST /rtc/{id}/subscribe/answer {session, sdp}                 the visitor's answer
                    These call Cloudflare on the visitor's behalf, so the API
                    token never reaches the browser.

Run locally:  cd agent && uvicorn app:app --port 8080 --env-file ../backend/.env
"""

import asyncio
import json
import os
import re
import sys
import uuid

import aiohttp
from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from loguru import logger

from bot import run_bot, run_cf_bot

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
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


# Flow (14): one conversation: the Cloudflare API client and the agent's CloudflareConnection.
class Call:
    """One WebRTC conversation: the agent's Cloudflare connection and the
    queue of events streaming to the visitor's page."""

    def __init__(self, http: aiohttp.ClientSession):
        from cf_transport import CloudflareConnection, CloudflareSFU

        self.id = uuid.uuid4().hex
        self.http = http
        self.sfu = CloudflareSFU(http)
        self.events: asyncio.Queue = asyncio.Queue()
        self.connection = CloudflareConnection(self.sfu, self.events.put_nowait)
        self.visitor_session: str | None = None


calls: dict[str, Call] = {}


def allowed(request: Request) -> bool:
    origin = request.headers.get("origin")
    return not origin or origin in allowed_origins()


# Flow (13): POST /session from rtcClient.ts (Flow 9): checks origin, Cloudflare keys and the session cap.
@app.post("/session")
async def session(request: Request):
    global active
    if not allowed(request):
        logger.warning(f"Rejected session from origin {request.headers.get('origin')}")
        return JSONResponse({"error": "forbidden"}, status_code=403)
    if not (os.getenv("CLOUDFLARE_APP_ID") and os.getenv("CLOUDFLARE_API_TOKEN")):
        return JSONResponse({"error": "WebRTC is not configured"}, status_code=503)
    if active >= MAX_CONCURRENT:
        return JSONResponse({"error": "Too many active conversations"}, status_code=503)

    # ?avatar=<name> picks the face Ditto animates (ditto_app.py AVATARS).
    # Only simple names pass; Ditto falls back to the default for unknown ones.
    avatar = request.query_params.get("avatar", "")
    avatar = avatar if re.fullmatch(r"[a-z0-9_-]{1,32}", avatar) else ""

    active += 1
    http = aiohttp.ClientSession()
    call = Call(http)
    try:
        # Flow (15): push the agent's voice + face tracks to Cloudflare (session 1, cf_transport.py). They stay empty until the first reply.
        await call.connection.publish()
    except Exception:
        logger.exception("Could not publish to Cloudflare")
        active -= 1
        await http.close()
        return JSONResponse({"error": "Could not start the conversation"}, status_code=503)
    calls[call.id] = call
    logger.info(f"Session opened over WebRTC ({active} active)")

    async def stream():
        global active
        # Flow (19): start the Pipecat bot (bot.py, Flow 39). The GPUs are warmed later (Flow 51).
        bot = asyncio.create_task(run_cf_bot(call.connection, avatar=avatar))
        try:
            # Flow (20): our conversation id: the browser's first SSE event (rtcClient.ts, Flow 10).
            yield sse({"type": "session", "id": call.id})
            quiet = 0.0
            while not bot.done():
                # A closed tab only shows up as a disconnect here; without this
                # check the agent (and its hold on Ditto) outlived the visitor.
                # Flow (21): forward events to the browser; notice a closed tab; keep-alive every 15 quiet seconds.
                if await request.is_disconnected():
                    logger.info("Visitor left; ending the session")
                    break
                try:
                    event = await asyncio.wait_for(call.events.get(), 1)
                    quiet = 0.0
                    if isinstance(event, dict):
                        yield sse(event)
                except asyncio.TimeoutError:
                    quiet += 1
                    if quiet >= 15:
                        quiet = 0.0
                        yield ": keep-alive\n\n"
            while not call.events.empty():
                event = call.events.get_nowait()
                if isinstance(event, dict):
                    yield sse(event)
            if bot.done() and not bot.cancelled() and bot.exception():
                logger.opt(exception=bot.exception()).error("Session crashed")
            yield sse({"type": "ended"})
        finally:
            # Flow (73): session over: cancel the bot, close the Cloudflare connections, free the slot.
            calls.pop(call.id, None)
            active -= 1
            # Close the media first: Pipecat's cancel can otherwise wait for
            # voice nobody is playing any more, and never finish. Then give the
            # pipeline a few seconds and move on regardless, so a stuck one
            # can't keep the session (and its GPU) alive.
            bot.cancel()
            try:
                await asyncio.wait_for(asyncio.shield(call.connection.close()), 5)
            except BaseException:
                pass
            if not bot.done():
                await asyncio.wait({bot}, timeout=5)
            if not bot.done():
                logger.warning("Pipeline did not stop within 5s of the session ending")
            await http.close()
            logger.info(f"Session ended ({active} active)")

    return StreamingResponse(
        stream(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


async def _call_for(request: Request, call_id: str) -> Call | JSONResponse:
    if not allowed(request):
        return JSONResponse({"error": "forbidden"}, status_code=403)
    call = calls.get(call_id)
    if not call:
        return JSONResponse({"error": "no such conversation"}, status_code=404)
    return call


# Flow (24): the visitor's mic offer (rtcClient.ts, Flow 23) -> Cloudflare session 2; only the SDP answer goes back (Flow 25).
@app.post("/rtc/{call_id}/publish")
async def rtc_publish(call_id: str, request: Request):
    from cf_transport import publish_visitor

    call = await _call_for(request, call_id)
    if isinstance(call, JSONResponse):
        return call
    body = await request.json()
    session_id, answer = await publish_visitor(call.sfu, body["sdp"], str(body["mid"]))
    call.visitor_session = session_id
    return {"sdp": answer}


# Flow (29): the visitor's mic is connected to Cloudflare: start pulling it (cf_transport.py, Flow 30).
@app.post("/rtc/{call_id}/mic")
async def rtc_mic(call_id: str, request: Request):
    """The visitor's mic is connected to Cloudflare: now the agent can pull it.
    Pulled any earlier, Cloudflare hands over a track with no media in it."""
    call = await _call_for(request, call_id)
    if isinstance(call, JSONResponse):
        return call
    if not call.visitor_session:
        return JSONResponse({"error": "publish the microphone first"}, status_code=409)
    asyncio.create_task(call.connection.subscribe_mic(call.visitor_session))
    return {"ok": True}


# Flow (33, 34): wait until the agent's face flows into Cloudflare, then pull voice + face into session 4 and return Cloudflare's offer.
@app.post("/rtc/{call_id}/subscribe")
async def rtc_subscribe(call_id: str, request: Request):
    from cf_transport import subscribe_visitor

    call = await _call_for(request, call_id)
    if isinstance(call, JSONResponse):
        return call
    await call.connection.wait_published()
    session_id, offer = await subscribe_visitor(call.sfu, call.connection.push_session)
    return {"session": session_id, "sdp": offer}


# Flow (37): the browser's answer (Flow 36) -> Cloudflare renegotiate: voice + face now reach the browser.
@app.post("/rtc/{call_id}/subscribe/answer")
async def rtc_subscribe_answer(call_id: str, request: Request):
    call = await _call_for(request, call_id)
    if isinstance(call, JSONResponse):
        return call
    body = await request.json()
    await call.sfu.answer(body["session"], body["sdp"])
    return {"ok": True}

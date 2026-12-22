import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  AGENT_MODEL,
  AGENT_VOICE,
  SEARCH_WORK_HISTORY_TOOL,
  SESSION_LIMITS,
  SYSTEM_INSTRUCTION,
} from '../agent/agent.config';
import { RagClient } from '../rag/rag.client';
import { GeminiSession, OUTPUT_SAMPLE_RATE } from '../gemini/gemini-session';
import { AvatarClient } from '../avatar/avatar.client';
import { VoiceClient } from '../voice/voice.client';
import { allowedOrigins } from '../main';

const WS_PATH = '/ws/browser';

/**
 * Gemini's free tier sometimes refuses a new session ("You exceeded your
 * current quota", close code 1011) and accepts one a little later. Each
 * refusal is retried after these waits, while the visitor is still on the
 * "preparing" screen, before giving up with a message.
 */
const CONNECT_RETRY_DELAYS_MS = [2_000, 5_000, 10_000];
/** A session that has not finished setting up by now is treated as refused. */
const SETUP_TIMEOUT_MS = 15_000;
/** Shown when Gemini will not start a session at all. */
const BUSY_MESSAGE =
  "Dhruv's AI is busy right now. Please try again in a minute.";

/** Discriminator on outbound binary frames. */
const TAG_AUDIO = 0x01;
const TAG_VIDEO = 0x02;

/**
 * Wire protocol, browser <-> gateway.
 *
 * Client -> server
 *   binary : PCM16 LE mono @16kHz, straight from the mic worklet
 *   text   : JSON control, currently only { type: 'interrupt' }
 *
 * Server -> client, binary frames are tagged by a leading byte:
 *   0x01 audio : [tag][uint32 LE sampleOffset][PCM16 LE mono @24kHz]
 *   0x02 video : [tag][uint8 turn][uint32 LE sampleOffset][uint16 LE cycleIdx]
 *                [uint16 LE x][uint16 LE y][uint16 LE w][uint16 LE h][JPEG]
 *
 * w/h are the DESTINATION box, which is larger than the JPEG: patches are
 * downscaled to fit the link budget and scaled back up when composited.
 *
 * `turn` wraps at 256 and exists because sampleOffset restarts at 0 every
 * turn, so a frame from an abandoned turn is otherwise indistinguishable from
 * a frame of the current one — and composited into it.
 *
 * Video frames are PATCHES, not whole frames: MuseTalk only repaints the face
 * region, so the client composites the patch over the source frame named by
 * cycleIdx (preloaded from /avatar/frames.bin). See PATCH_MODE in
 * avatar/modal_app.py for why.
 *   text       : JSON events (state, transcript, interrupted, error)
 *
 * `sampleOffset` is what lets the avatar lock video to audio. It counts samples
 * at 24kHz from the start of the current agent turn, and resets on every new
 * turn and on interruption — so the client's playback clock and the frame
 * buffer share one origin. See frontend/src/lib/avatarSync.ts.
 */
type ClientMessage = { type: 'interrupt' };

type ServerEvent =
  | { type: 'preparing' }
  | { type: 'ready' }
  | { type: 'state'; state: 'listening' | 'speaking'; turn: number }
  /** Agent is blocked on a tool call and cannot speak until it returns. */
  | { type: 'thinking' }
  | { type: 'transcript'; role: 'user' | 'agent'; text: string }
  | { type: 'interrupted' }
  | { type: 'closed'; reason: string }
  | { type: 'error'; message: string };

@Injectable()
export class BrowserGateway
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(BrowserGateway.name);
  /** Shared across sessions so the access token is minted once, not per visitor. */
  private readonly rag = new RagClient();
  private wss?: WebSocketServer;
  private active = 0;

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  onApplicationBootstrap(): void {
    const server = this.adapterHost.httpAdapter.getHttpServer() as Server;
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (req: IncomingMessage, socket: Duplex, head) => {
      const { pathname } = new URL(req.url ?? '', 'http://localhost');
      if (pathname !== WS_PATH) return; // another handler may own this path

      // CORS does not apply to WebSockets, so the origin check has to be here.
      if (!this.isAllowedOrigin(req.headers.origin)) {
        this.logger.warn(`Rejected upgrade from origin ${req.headers.origin}`);
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss!.handleUpgrade(req, socket, head, (ws) =>
        this.handleConnection(ws),
      );
    });

    this.logger.log(`Browser agent listening on ${WS_PATH}`);
  }

  onApplicationShutdown(): void {
    this.wss?.close();
  }

  private isAllowedOrigin(origin?: string): boolean {
    // Same-origin requests and non-browser clients omit the header entirely.
    if (!origin) return true;
    // A list, because Vercel serves the production domain and every preview
    // deployment from different hostnames.
    return allowedOrigins().includes(origin);
  }

  private handleConnection(ws: WebSocket): void {
    if (this.active >= SESSION_LIMITS.maxConcurrent) {
      this.send(ws, {
        type: 'error',
        message: 'Too many active conversations',
      });
      ws.close(1013, 'busy');
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      this.send(ws, { type: 'error', message: 'Agent is not configured' });
      ws.close(1011, 'missing api key');
      return;
    }

    this.active++;
    this.logger.log(`Session opened (${this.active} active)`);

    const session = new GeminiSession({
      apiKey,
      model: AGENT_MODEL,
      voice: AGENT_VOICE,
      systemInstruction: SYSTEM_INSTRUCTION,
      // Omit the tool entirely when there is no corpus, rather than declaring
      // one that can only ever return nothing.
      ...(this.rag.configured ? { tools: [SEARCH_WORK_HISTORY_TOOL] } : {}),
    });

    const avatar = new AvatarClient();
    // Cloned voice. When it warms, it speaks Gemini's reply text and Gemini's
    // own audio is dropped; otherwise Gemini's preset voice is used as before.
    const voice = new VoiceClient();
    let useVoice = false;
    // Start warming both GPU containers immediately and in parallel with the
    // Gemini handshake, but hold the greeting until they resolve — see
    // setupComplete below.
    this.send(ws, { type: 'preparing' });
    const avatarReady = avatar.warm();
    const voiceReady = voice.warm();

    /** Samples of agent audio emitted in the current turn. */
    let sampleOffset = 0;
    /** Wraps at 256 to fit one byte on the wire; only equality matters. */
    let turn = 0;
    let closed = false;
    /** Gemini has finished setting up; before this, a close means "retry". */
    let geminiReady = false;
    let connectAttempts = 0;
    let retryPending = false;
    let setupTimer: NodeJS.Timeout | undefined;

    // Guards. Both are server-side because the client cannot be trusted to
    // hang up, and an abandoned open socket bills for as long as it lives.
    const maxDuration = setTimeout(
      () => teardown('time limit reached'),
      SESSION_LIMITS.maxDurationMs,
    );
    let idle = setTimeout(() => teardown('idle'), SESSION_LIMITS.idleTimeoutMs);
    const touch = () => {
      clearTimeout(idle);
      idle = setTimeout(() => teardown('idle'), SESSION_LIMITS.idleTimeoutMs);
    };

    const teardown = (reason: string) => {
      if (closed) return;
      closed = true;
      clearTimeout(maxDuration);
      clearTimeout(idle);
      clearTimeout(setupTimer);
      voice.reset();
      session.close();
      this.active = Math.max(0, this.active - 1);
      this.logger.log(`Session closed: ${reason} (${this.active} active)`);
      if (ws.readyState === WebSocket.OPEN) {
        this.send(ws, { type: 'closed', reason });
        ws.close(1000, reason);
      }
    };

    session.on('setupComplete', () => {
      geminiReady = true;
      clearTimeout(setupTimer);
      if (connectAttempts > 0) {
        this.logger.log(`Gemini session started on retry ${connectAttempts}`);
      }
      // Wait for the GPU container before letting the agent speak. Greeting
      // into a cold container means the first reply — the one that sets the
      // impression — is the only one without lip sync. warm() resolves false
      // rather than throwing, so a broken avatar service still yields a
      // working conversation over the idle loop.
      void Promise.all([avatarReady, voiceReady]).then(([, voiceOk]) => {
        if (closed) return;
        useVoice = voiceOk;
        this.logger.log(
          `Speaking with ${useVoice ? 'the cloned voice' : "Gemini's preset voice"}`,
        );
        this.send(ws, { type: 'ready' });
        // Nudge the agent to greet first, so the visitor isn't met with
        // silence and left wondering whether their microphone works.
        session.sendText('The visitor just connected. Greet them.');
      });
    });

    session.on('toolCall', (calls) => {
      // Generation is blocked until every call gets a response, so each one
      // must be answered — including names we don't recognise.
      void (async () => {
        const responses = await Promise.all(
          calls.map(async (call) => {
            if (call.name !== SEARCH_WORK_HISTORY_TOOL.name) {
              return {
                id: call.id,
                name: call.name,
                response: { error: 'unknown tool' },
              };
            }

            const rawQuery = call.args?.query;
            const query = typeof rawQuery === 'string' ? rawQuery : '';
            // Retrieval runs 700ms-1.3s and generation is blocked for all of
            // it, so tell the client to show something rather than letting the
            // avatar sit frozen mid-conversation.
            this.send(ws, { type: 'thinking' });
            const started = Date.now();
            const chunks = await this.rag.search(query);
            this.logger.log(
              `search_work_history(${JSON.stringify(query)}) -> ` +
                `${chunks.length} chunks in ${Date.now() - started}ms`,
            );

            // Tell the model plainly when there is nothing, so it says it
            // doesn't know instead of filling the gap.
            if (chunks.length === 0) {
              return {
                id: call.id,
                name: call.name,
                response: {
                  found: false,
                  instruction:
                    'Nothing in the knowledge base covers this. Say you would ' +
                    'rather he answer it directly, and offer to take their email.',
                },
              };
            }

            return {
              id: call.id,
              name: call.name,
              response: {
                found: true,
                instruction:
                  'Answer from these excerpts only, in two or three spoken ' +
                  'sentences. Do not read them out or list them.',
                excerpts: chunks.map((c) => ({
                  source: c.source,
                  text: c.text,
                })),
              },
            };
          }),
        );

        if (closed) return;
        session.sendToolResponse(responses);
      })();
    });

    const startTurn = () => {
      sampleOffset = 0;
      turn = (turn + 1) % 256;
      // reset() also aborts anything still generating for the previous turn.
      avatar.reset();
      this.send(ws, { type: 'state', state: 'speaking', turn });
    };

    const sendAudio = (chunk: Buffer) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      const framed = Buffer.allocUnsafe(5 + chunk.length);
      framed.writeUInt8(TAG_AUDIO, 0);
      framed.writeUInt32LE(sampleOffset, 1);
      chunk.copy(framed, 5);
      ws.send(framed);

      // Audio goes out immediately and video catches up — lip sync must never
      // delay speech. Late frames are dropped client-side rather than played
      // out of position, so the mouth can lag but cannot desync.
      const forTurn = turn;
      void avatar.push(chunk).then((result) => sendFrames(result, forTurn));

      sampleOffset += chunk.length / 2; // PCM16: 2 bytes per sample
    };

    const sendFrames = (
      result: Awaited<ReturnType<AvatarClient['push']>>,
      forTurn: number,
    ) => {
      if (!result || ws.readyState !== WebSocket.OPEN) return;
      // Raced past the turn it belongs to; the client would reject it anyway.
      if (forTurn !== turn) return;
      const samplesPerFrame = OUTPUT_SAMPLE_RATE / result.fps;

      result.patches.forEach((patch, index) => {
        const offset =
          result.sampleOffset + Math.round(index * samplesPerFrame);
        // Only the origin travels: the patch's own width and height come free
        // from the decoded bitmap on the other side.
        const framed = Buffer.allocUnsafe(16 + patch.jpeg.length);
        framed.writeUInt8(TAG_VIDEO, 0);
        framed.writeUInt8(forTurn, 1);
        framed.writeUInt32LE(offset, 2);
        framed.writeUInt16LE(patch.cycleIdx, 6);
        framed.writeUInt16LE(patch.x, 8);
        framed.writeUInt16LE(patch.y, 10);
        framed.writeUInt16LE(patch.width, 12);
        framed.writeUInt16LE(patch.height, 14);
        patch.jpeg.copy(framed, 16);
        ws.send(framed);
      });
    };

    const endTurn = () => {
      // Flush the tail so the last words of a turn still animate.
      const forTurn = turn;
      void avatar.flush().then((result) => sendFrames(result, forTurn));
      this.send(ws, { type: 'state', state: 'listening', turn });
    };

    // Gemini's own voice, used when the cloned voice is unavailable.
    session.on('aiStartSpeaking', () => !useVoice && startTurn());
    session.on('audio', (chunk) => !useVoice && sendAudio(chunk));
    session.on('aiStopSpeaking', () => !useVoice && endTurn());

    // Cloned voice: Gemini's reply text in, Dhruv's voice out. The turn lasts
    // until the last sentence is spoken, not until Gemini finishes writing,
    // so the browser keeps the mic closed while the avatar is still talking.
    session.on('aiTextDelta', (text) => useVoice && voice.push(text));
    session.on('turnComplete', () => useVoice && voice.end());
    voice.on('start', startTurn);
    voice.on('audio', sendAudio);
    voice.on('done', endTurn);

    session.on('interrupted', () => {
      voice.reset();
      sampleOffset = 0;
      turn = (turn + 1) % 256;
      avatar.reset();
      this.send(ws, { type: 'interrupted' });
    });

    session.on('userTranscript', (text) =>
      this.send(ws, { type: 'transcript', role: 'user', text }),
    );
    session.on('aiTranscript', (text) =>
      this.send(ws, { type: 'transcript', role: 'agent', text }),
    );

    session.on('error', (error) => {
      // Before setup, the close that follows is what decides: it retries.
      if (!geminiReady) {
        this.logger.warn(`Gemini error while starting: ${error.message}`);
        return;
      }
      this.logger.error(`Gemini session error: ${error.message}`);
      this.send(ws, { type: 'error', message: 'Agent error' });
      teardown('agent error');
    });

    session.on('close', (code, reason) => {
      if (closed) return; // our own teardown
      if (!geminiReady) {
        retryOrFail(`closed ${code} ${reason}`);
        return;
      }
      // Gemini ended a conversation in progress. Without this the page sat
      // frozen with an open socket until the idle timer fired.
      this.logger.warn(
        `Gemini closed the session mid-conversation: ${code} ${reason}`,
      );
      this.send(ws, {
        type: 'error',
        message: 'The conversation was cut off. Please start again.',
      });
      teardown('agent closed');
    });

    // The connection lives ~10 minutes; our own cap is shorter, so a goAway
    // means something unexpected. Close rather than half-work.
    session.on('goAway', (seconds) => {
      this.logger.warn(`Server goAway in ${seconds}s`);
      teardown('server closing');
    });

    ws.on('message', (data: Buffer, isBinary: boolean) => {
      touch();

      if (isBinary) {
        // Mic audio, already PCM16 @16kHz — no transcode needed on this path.
        session.sendAudio(data);
        return;
      }

      try {
        const message = JSON.parse(data.toString()) as ClientMessage;
        if (message.type === 'interrupt') session.interrupt();
      } catch {
        this.logger.warn('Ignoring malformed control message');
      }
    });

    ws.on('close', () => teardown('client disconnected'));
    ws.on('error', () => teardown('socket error'));

    const retryOrFail = (why: string) => {
      if (closed || geminiReady || retryPending) return;
      clearTimeout(setupTimer);
      if (connectAttempts >= CONNECT_RETRY_DELAYS_MS.length) {
        this.logger.error(
          `Gemini refused to start after ${connectAttempts + 1} attempts (last: ${why})`,
        );
        this.send(ws, { type: 'error', message: BUSY_MESSAGE });
        teardown('agent unavailable');
        return;
      }
      const delay = CONNECT_RETRY_DELAYS_MS[connectAttempts++];
      this.logger.warn(
        `Gemini refused to start (${why}); retry ${connectAttempts} in ${delay}ms`,
      );
      retryPending = true;
      setTimeout(() => {
        retryPending = false;
        connectGemini();
      }, delay);
    };

    const connectGemini = () => {
      if (closed) return;
      clearTimeout(setupTimer);
      setupTimer = setTimeout(() => {
        if (closed || geminiReady) return;
        session.close();
        retryOrFail(`no setup within ${SETUP_TIMEOUT_MS}ms`);
      }, SETUP_TIMEOUT_MS);
      session.connect().catch((error: Error) => {
        retryOrFail(`connect failed: ${error.message}`);
      });
    };

    connectGemini();
  }

  private send(ws: WebSocket, event: ServerEvent): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
  }
}

/** Exported for the client so the two sides can't drift on the frame layout. */
export const AUDIO_FRAME_HEADER_BYTES = 4;
export { OUTPUT_SAMPLE_RATE };

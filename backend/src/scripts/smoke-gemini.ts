/**
 * End-to-end smoke test against the real Gemini Live API.
 *
 *   pnpm build && node dist/scripts/smoke-gemini.js
 *
 * Opens a session, asks for one short spoken sentence, and reports the numbers
 * that actually matter for a voice agent — above all **time to first audio**,
 * which is what a caller experiences as "did this thing hear me?".
 *
 * Deliberately dependency-free on the Nest bootstrap so it can be run against a
 * broken app, and so a failure here points at the API rather than at wiring.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GeminiSession, OUTPUT_SAMPLE_RATE } from '../gemini/gemini-session';

/** Minimal .env reader — avoids caring whether dotenv is hoisted by pnpm. */
function loadEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  let raw: string;
  try {
    raw = readFileSync(join(process.cwd(), '.env'), 'utf8');
  } catch {
    return env;
  }
  for (const line of raw.split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const TIMEOUT_MS = 30_000;

async function main(): Promise<void> {
  const env = { ...loadEnv(), ...process.env };
  const apiKey = env.GEMINI_API_KEY;
  const model = env.GEMINI_LIVE_MODEL ?? 'gemini-3.1-flash-live-preview';
  const voice = env.GEMINI_VOICE ?? 'Kore';

  if (!apiKey) {
    console.error('❌ GEMINI_API_KEY is not set in backend/.env');
    process.exit(1);
  }

  console.log(`model : ${model}`);
  console.log(`voice : ${voice}\n`);

  const session = new GeminiSession({
    apiKey,
    model,
    voice,
    systemInstruction:
      'You are a concise assistant. Answer in one short sentence.',
  });

  const started = Date.now();
  let connectedAt = 0;
  let firstAudioAt = 0;
  let audioBytes = 0;
  let chunks = 0;
  const transcripts: string[] = [];

  const done = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`no turnComplete within ${TIMEOUT_MS}ms`)),
      TIMEOUT_MS,
    );

    session.on('setupComplete', () => {
      connectedAt = Date.now();
      console.log(`✓ setupComplete        ${connectedAt - started}ms`);
      // Text in, audio out — exercises the same path speech would take without
      // needing a microphone.
      session.sendText('Say hello and tell me what you are, in one sentence.');
    });

    session.on('audio', (chunk) => {
      if (!firstAudioAt) {
        firstAudioAt = Date.now();
        console.log(`✓ first audio chunk    ${firstAudioAt - started}ms`);
      }
      audioBytes += chunk.length;
      chunks++;
    });

    session.on('aiTranscript', (text) => transcripts.push(text));

    session.on('turnComplete', () => {
      clearTimeout(timer);
      resolve();
    });

    session.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });

  await session.connect();
  await done;

  // PCM16 mono: 2 bytes per sample.
  const seconds = audioBytes / 2 / OUTPUT_SAMPLE_RATE;

  console.log(`\naudio   : ${chunks} chunks, ${audioBytes} bytes`);
  console.log(`duration: ${seconds.toFixed(2)}s of speech`);
  console.log(`said    : ${transcripts.join(' ') || '(no transcript)'}`);

  const ttfa = firstAudioAt - connectedAt;
  console.log(`\ntime to first audio after setup: ${ttfa}ms`);
  console.log(
    ttfa < 1500
      ? '✅ within budget for a natural-feeling turn'
      : '⚠️  slower than the <1.5s target — check thinkingLevel and region',
  );

  session.close();
}

main()
  .then(() => process.exit(0))
  .catch((error: Error) => {
    console.error(`\n❌ ${error.message}`);
    process.exit(1);
  });

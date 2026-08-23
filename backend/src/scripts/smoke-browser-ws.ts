/**
 * End-to-end test of the browser gateway socket.
 *
 *   pnpm build && node dist/scripts/smoke-browser-ws.js
 *
 * Requires the server running on PORT (default 8080). Connects exactly as the
 * browser will, and asserts the wire contract the frontend depends on:
 * the 4-byte sampleOffset header, offsets advancing by 2 bytes per sample, and
 * a greeting arriving without the client sending any audio.
 */
import { WebSocket } from 'ws';

const PORT = process.env.PORT ?? 8080;
const URL = `ws://localhost:${PORT}/ws/browser`;
const TIMEOUT_MS = 30_000;

async function main(): Promise<void> {
  console.log(`connecting to ${URL}\n`);
  const ws = new WebSocket(URL);

  const started = Date.now();
  let readyAt = 0;
  let firstAudioAt = 0;
  let frames = 0;
  let audioBytes = 0;
  let expectedOffset = 0;
  let offsetErrors = 0;
  let videoFrames = 0;
  let videoBytes = 0;
  let firstVideoAt = 0;
  const transcripts: string[] = [];

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`no agent turn within ${TIMEOUT_MS}ms`)),
      TIMEOUT_MS,
    );
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };

    ws.on('open', () =>
      console.log(`✓ socket open           ${Date.now() - started}ms`),
    );

    ws.on('message', (data: Buffer, isBinary: boolean) => {
      if (isBinary) {
        // Binary frames are tagged: 0x01 audio, 0x02 lip-synced video.
        const tag = data.readUInt8(0);

        if (tag === 0x02) {
          if (!firstVideoAt) {
            firstVideoAt = Date.now();
            console.log(`✓ first VIDEO frame     ${firstVideoAt - started}ms`);
          }
          videoFrames++;
          videoBytes += data.length - 7;
          return;
        }

        if (!firstAudioAt) {
          firstAudioAt = Date.now();
          console.log(`✓ first audio frame     ${firstAudioAt - started}ms`);
        }

        const offset = data.readUInt32LE(1);
        const pcmBytes = data.length - 5;

        // Offsets must advance by exactly one sample per 2 bytes of PCM16.
        if (offset !== expectedOffset) {
          offsetErrors++;
          console.log(`  ✗ offset ${offset}, expected ${expectedOffset}`);
        }
        expectedOffset = offset + pcmBytes / 2;

        frames++;
        audioBytes += pcmBytes;
        return;
      }

      const event = JSON.parse(data.toString()) as {
        type: string;
        state?: string;
        role?: string;
        text?: string;
        message?: string;
        reason?: string;
      };

      switch (event.type) {
        case 'ready':
          readyAt = Date.now();
          console.log(`✓ ready                 ${readyAt - started}ms`);
          break;
        case 'state':
          console.log(`  state: ${event.state}`);
          // Video lags audio by a full round trip to the GPU, so the turn
          // ending is not the end of the test — give frames time to land.
          if (event.state === 'listening' && frames > 0) {
            console.log('  (turn over, waiting 15s for lip-sync frames…)');
            setTimeout(finish, 15_000);
          }
          break;
        case 'transcript':
          transcripts.push(`${event.role}: ${event.text}`);
          break;
        case 'error':
          clearTimeout(timer);
          reject(new Error(event.message ?? 'server error'));
          break;
      }
    });

    ws.on('error', (error: Error) => {
      clearTimeout(timer);
      reject(error);
    });
  });

  const seconds = audioBytes / 2 / 24_000;
  console.log(`\nframes    : ${frames}`);
  console.log(`audio     : ${audioBytes} bytes → ${seconds.toFixed(2)}s`);
  console.log(
    `offsets   : ${offsetErrors === 0 ? '✅ contiguous' : `❌ ${offsetErrors} gaps`}`,
  );
  for (const line of transcripts) console.log(`  ${line}`);

  if (readyAt && firstAudioAt) {
    console.log(`\ngreeting latency after ready: ${firstAudioAt - readyAt}ms`);
  }

  console.log(`\n── lip sync ──`);
  if (videoFrames > 0) {
    console.log(`video frames : ${videoFrames}`);
    console.log(`video bytes  : ${(videoBytes / 1024).toFixed(0)} KB`);
    console.log(`lag behind audio: ${firstVideoAt - firstAudioAt}ms`);
    console.log('✅ lip-sync frames are reaching the client');
  } else {
    console.log('❌ NO video frames arrived.');
    console.log('   Check the backend log for one of:');
    console.log('     "Lip sync DISABLED"        -> env not loaded, restart');
    console.log(
      '     "Avatar generation failed" -> endpoint/token/service error',
    );
    console.log('     (no AvatarClient lines)    -> push() never called');
  }

  ws.close();
  if (offsetErrors > 0) throw new Error('sampleOffset contract violated');
}

main()
  .then(() => {
    console.log('\n✅ browser gateway contract holds');
    process.exit(0);
  })
  .catch((error: Error) => {
    console.error(`\n❌ ${error.message}`);
    process.exit(1);
  });

/**
 * Audio format bridging between telephony and the Live API.
 *
 *   Twilio Media Streams : G.711 μ-law, 8kHz, mono, base64
 *   Gemini Live input    : PCM16 LE, 16kHz, mono
 *   Gemini Live output   : PCM16 LE, 24kHz, mono
 *
 * Both conversions are lookup-table driven and allocation-light, because they
 * run on every 20ms frame for the whole call.
 *
 * Ported from the mple-nestjs gateway, which had these inline on the gateway
 * class. Pulled out here so they can be tested without standing up a socket.
 */

/** Standard G.711 μ-law constants. */
const BIAS = 0x84;
const CLIP = 32635;

/**
 * μ-law byte -> PCM16 sample. Only 256 possible inputs, so a full table.
 */
const ULAW_DECODE_TABLE: Int16Array = (() => {
  const table = new Int16Array(256);
  for (let i = 0; i < 256; i++) {
    const ulaw = ~i;
    const sign = ulaw & 0x80;
    const exponent = (ulaw >> 4) & 0x07;
    const mantissa = ulaw & 0x0f;
    let sample = (0x21 | (mantissa << 1)) << (exponent + 2);
    sample -= BIAS;
    table[i] = sign ? -sample : sample;
  }
  return table;
})();

/**
 * PCM16 sample -> μ-law byte, indexed by the unsigned 16-bit sample value.
 *
 * 64K entries costs 64KB once at startup and turns the per-sample encode into
 * a single array read — worth it when this runs 8000 times a second per call.
 */
const ULAW_ENCODE_TABLE: Uint8Array = (() => {
  const table = new Uint8Array(65536);
  for (let i = 0; i < 65536; i++) {
    // Reinterpret the index as a signed 16-bit sample.
    let sample = i >= 32768 ? i - 65536 : i;

    const sign = sample < 0 ? 0x80 : 0x00;
    if (sample < 0) sample = -sample;
    if (sample > CLIP) sample = CLIP;
    sample += BIAS;

    // Find the exponent: position of the highest set bit above the bias.
    let exponent = 7;
    for (let mask = 0x4000; (sample & mask) === 0 && exponent > 0; mask >>= 1) {
      exponent--;
    }

    const mantissa = (sample >> (exponent + 3)) & 0x0f;
    table[i] = ~(sign | (exponent << 4) | mantissa) & 0xff;
  }
  return table;
})();

/**
 * Read a Buffer as Int16Array without copying when alignment allows.
 *
 * Node pools small Buffers, so `byteOffset` is frequently odd — constructing an
 * Int16Array over an odd offset throws. Falls back to a copy in that case.
 */
function asInt16(buffer: Buffer): Int16Array {
  if (buffer.byteOffset % 2 === 0) {
    return new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length >> 1);
  }
  const aligned = Buffer.allocUnsafe(buffer.length);
  buffer.copy(aligned);
  return new Int16Array(
    aligned.buffer,
    aligned.byteOffset,
    aligned.length >> 1,
  );
}

/** Reinterpret Int16 samples as a little-endian byte Buffer. */
export function int16ToBuffer(samples: Int16Array): Buffer {
  return Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
}

// ── inbound: Twilio -> Gemini ────────────────────────────────────────────────

/** Decode μ-law bytes to PCM16 samples at the same (8kHz) rate. */
export function ulawToPcm16(ulaw: Buffer): Int16Array {
  const out = new Int16Array(ulaw.length);
  for (let i = 0; i < ulaw.length; i++) out[i] = ULAW_DECODE_TABLE[ulaw[i]];
  return out;
}

/**
 * 8kHz -> 16kHz by sample duplication (zero-order hold).
 *
 * Crude, but the Live API resamples server-side anyway and speech survives it
 * fine. Linear interpolation would be marginally smoother at real CPU cost per
 * frame; not worth it here.
 */
export function upsample8kTo16k(samples: Int16Array): Int16Array {
  const out = new Int16Array(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    out[i * 2] = samples[i];
    out[i * 2 + 1] = samples[i];
  }
  return out;
}

/**
 * Full inbound path: a Twilio base64 μ-law frame to the PCM16 16kHz Buffer
 * the Live API expects on `sendRealtimeInput({ audio })`.
 */
export function twilioFrameToPcm16k(base64Payload: string): Buffer {
  const ulaw = Buffer.from(base64Payload, 'base64');
  return int16ToBuffer(upsample8kTo16k(ulawToPcm16(ulaw)));
}

// ── outbound: Gemini -> Twilio ───────────────────────────────────────────────

/**
 * 24kHz -> 8kHz by averaging each group of 3 samples.
 *
 * The average doubles as a cheap box-filter low-pass. Plain decimation without
 * it aliases badly and sounds metallic, which is the classic bug here.
 */
export function downsample24kTo8k(pcm24k: Buffer): Int16Array {
  const samples = asInt16(pcm24k);
  const outLength = Math.floor(samples.length / 3);
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const base = i * 3;
    out[i] = Math.round(
      ((samples[base] || 0) +
        (samples[base + 1] || 0) +
        (samples[base + 2] || 0)) /
        3,
    );
  }
  return out;
}

/** Encode PCM16 samples to μ-law bytes at the same rate. */
export function pcm16ToUlaw(samples: Int16Array): Buffer {
  const out = Buffer.allocUnsafe(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = ULAW_ENCODE_TABLE[samples[i] & 0xffff];
  }
  return out;
}

/**
 * Full outbound path: a Gemini PCM16 24kHz chunk to the base64 μ-law payload
 * Twilio expects in a `media` message.
 */
export function pcm24kToTwilioFrame(pcm24k: Buffer): string {
  return pcm16ToUlaw(downsample24kTo8k(pcm24k)).toString('base64');
}

/**
 * Microphone capture worklet.
 *
 * Runs on the audio thread and forwards raw Float32 mono frames to the main
 * thread, batched so we post roughly every 20ms instead of every 128 samples.
 * Posting per render quantum would be ~375 messages/second and shows up as
 * jank; batching cuts that to ~50.
 *
 * Conversion to PCM16 and any resampling happen on the main thread, where the
 * context's real sample rate is known.
 */
const BATCH_SAMPLES = 512;

class MicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(BATCH_SAMPLES);
    this.filled = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    // No input connected yet, or the track ended. Keep the node alive.
    if (!channel) return true;

    for (let i = 0; i < channel.length; i++) {
      this.buffer[this.filled++] = channel[i];

      if (this.filled === BATCH_SAMPLES) {
        // Transfer a copy — the backing buffer is reused for the next batch.
        const batch = this.buffer.slice(0);
        this.port.postMessage(batch, [batch.buffer]);
        this.filled = 0;
      }
    }

    return true;
  }
}

registerProcessor("mic-capture", MicCaptureProcessor);

"use client";

import { useEffect, useRef, useState } from "react";
import type { AvatarFrameBuffer, PlaybackClock } from "@/lib/avatarSync";

export type AvatarState =
  | "idle"
  | "connecting"
  | "preparing"
  | "listening"
  | "thinking"
  | "speaking";

type Props = {
  state: AvatarState;
  /** Looping source video of me. Absent until the take is recorded. */
  idleSrc?: string;
  /** Still frame shown while the GPU container warms. Same crop as the loop. */
  posterSrc?: string;
  /** Live MuseTalk output. When both are present the canvas takes over. */
  frameBuffer?: AvatarFrameBuffer;
  clock?: PlaybackClock;
  /** WebRTC: the agent's face as a video track, shown while it speaks. */
  liveStream?: MediaStream | null;
  className?: string;
};

/**
 * Renders the avatar in one of two modes:
 *
 *  - **idle video** — a looping take of me, used whenever the agent isn't
 *    speaking, and as the permanent fallback if MuseTalk isn't wired up.
 *  - **frame stream** — MuseTalk's lip-synced output, drawn to a canvas and
 *    driven by the audio playback clock rather than wall time.
 *
 * MuseTalk generates a 256x256 face region which it pastes back into the
 * 512x512 source frame, so this is intentionally capped around 320px. Scaling
 * it to a hero-sized video would show the softness.
 */
export function AvatarStage({
  state,
  idleSrc,
  posterSrc = "/avatar/poster.png",
  frameBuffer,
  clock,
  liveStream,
  className = "",
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const liveRef = useRef<HTMLVideoElement>(null);
  const live = Boolean(liveStream) && state === "speaking";

  // Attach the WebRTC track once; it keeps playing behind the idle loop so
  // the switch on "speaking" is instant.
  useEffect(() => {
    const element = liveRef.current;
    if (!element) return;
    // Flow (38): the voice + face stream from Cloudflare plays in the avatar <video>.
    element.srcObject = liveStream ?? null;
    if (liveStream) void element.play().catch(() => undefined);
  }, [liveStream]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Only a file that can't load counts as failed. A refused play() (iOS Low
  // Power Mode blocks autoplay; a source change aborts the pending play) used
  // to set this too, which hid the face behind the placeholder for good.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const videoFailed = failedSrc !== null && failedSrc === idleSrc;

  const streaming = Boolean(frameBuffer && clock && state === "speaking");

  // Nothing is worth showing until the gateway says the GPU container is up:
  // before "ready" the agent cannot answer, so a looping video of me sitting
  // there reads as a broken avatar rather than a loading one. These three
  // states are exactly the ones reachable after the gateway's `ready` event.
  const streamReady =
    state === "listening" || state === "thinking" || state === "speaking";
  const hasSource = Boolean(idleSrc) && !videoFailed;
  // The video stays mounted even while frames stream; the canvas is layered on
  // top. Unmounting it would reset playback and flash a black frame every time
  // the agent starts or stops talking.
  const showVideo = hasSource && streamReady;

  // Draw loop — runs only while frames are actually streaming.
  useEffect(() => {
    if (!streaming || !frameBuffer || !clock) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let raf = 0;
    const draw = () => {
      const image = frameBuffer.frameAt(clock.position());
      if (image) {
        // Size the backing store to the frames themselves rather than to a
        // constant. A fixed 256 canvas silently downsampled every frame the
        // GPU sent, so raising the server's FRAME_SIZE would have had no
        // visible effect at all — and the avatar dropped to a fifth of the
        // idle loop's pixels the instant the agent started speaking.
        if (canvas.width !== image.width || canvas.height !== image.height) {
          canvas.width = image.width;
          canvas.height = image.height;
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(raf);
  }, [streaming, frameBuffer, clock]);

  // Keep the loop running in every state, not just "idle". Gating playback on
  // state left the video frozen on a single frame the moment the agent started
  // talking — which reads exactly like lip sync being broken.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !showVideo) return;
    // If the browser refuses to autoplay, the poster still shows the face;
    // try again on the visitor's next tap, which counts as permission.
    const retry = () => void video.play().catch(() => undefined);
    video.play().catch(() => {
      document.addEventListener("pointerdown", retry, { once: true });
    });
    return () => document.removeEventListener("pointerdown", retry);
  }, [showVideo, idleSrc]);

  return (
    <div
      className={`relative aspect-square w-full overflow-hidden rounded-2xl border border-line bg-elev ${className}`}
    >
      {showVideo && (
        <video
          ref={videoRef}
          src={idleSrc}
          poster={posterSrc}
          muted
          loop
          playsInline
          autoPlay
          onError={() => setFailedSrc(idleSrc ?? null)}
          className="h-full w-full object-cover"
        />
      )}

      {/* Layered over the idle video so the switch is a crossfade rather than
          a remount. Hidden rather than unmounted so the draw loop's canvas ref
          stays stable across turns. */}
      <canvas
        ref={canvasRef}
        width={320}
        height={320}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${
          streaming ? "opacity-100" : "opacity-0"
        }`}
      />

      {liveStream && (
        <video
          ref={liveRef}
          muted
          playsInline
          autoPlay
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${
            live ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Warming up: a still of the same crop, so the switch to the loop is a
          change in motion rather than a change in framing. */}
      {hasSource && !streamReady && (
        <AvatarWarmup state={state} posterSrc={posterSrc} />
      )}

      {/* Fallback whenever there's no take to play at all. */}
      {!hasSource && !streaming && !live && <AvatarPlaceholder state={state} />}

      <StatusBadge state={state} />
    </div>
  );
}

/**
 * How long a cold start takes, in seconds: Cloud Run and the Ditto GPU
 * container waking together measured about 9-11s end to end. The countdown is
 * a worst case, not a prediction, so the wait reads as bounded rather than
 * hung; it degrades to "almost ready" rather than going negative.
 */
const WARMUP_SECONDS = 20;

function AvatarWarmup({
  state,
  posterSrc,
}: {
  state: AvatarState;
  posterSrc: string;
}) {
  const [elapsed, setElapsed] = useState(0);

  // Only counts while something is actually being waited on. In "idle" the
  // widget is open but nothing has been started, so a countdown would be
  // claiming progress that isn't happening.
  const warming = state === "connecting" || state === "preparing";

  useEffect(() => {
    if (!warming) return;
    const id = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [warming]);

  const left = Math.max(0, WARMUP_SECONDS - elapsed);

  return (
    <div className="absolute inset-0 bg-elev">
      {/* Full-bleed still of the same crop as the loop, so the pane already
          looks like the video it is about to become. */}
      <img
        src={posterSrc}
        alt=""
        className={`h-full w-full object-cover transition-[filter,opacity] duration-300 ${
          warming ? "opacity-60 blur-[1px]" : "opacity-100"
        }`}
      />

      {warming && (
        <div className="absolute inset-0 grid place-items-center">
          <span
            className="h-14 w-14 animate-spin rounded-full border-2 border-white/15 border-t-accent"
            style={{ animationDuration: "1.1s" }}
            aria-hidden
          />
          <p
            className="absolute bottom-4 rounded-full bg-bg/80 px-3 py-1 font-mono text-[10px] tracking-wider text-muted uppercase backdrop-blur-sm"
            aria-live="polite"
          >
            {state === "connecting"
              ? "connecting"
              : left > 0
                ? `warming up · ~${left}s`
                : "almost ready"}
          </p>
        </div>
      )}
    </div>
  );
}

function AvatarPlaceholder({ state }: { state: AvatarState }) {
  return (
    <div className="bg-dotgrid absolute inset-0 grid place-items-center">
      <div className="relative grid place-items-center">
        {state !== "idle" && (
          <span className="animate-pulse-ring absolute h-24 w-24 rounded-full bg-accent/40" />
        )}
        <span className="relative grid h-20 w-20 place-items-center rounded-full border border-accent-dim bg-surface font-mono text-2xl text-accent">
          dk
        </span>
      </div>
      <p className="label-mono absolute bottom-4 text-center text-[10px]">
        avatar pending source video
      </p>
    </div>
  );
}

const STATUS_COPY: Record<AvatarState, string | null> = {
  idle: null,
  connecting: "Connecting",
  preparing: "Warming up",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};

function StatusBadge({ state }: { state: AvatarState }) {
  const copy = STATUS_COPY[state];
  if (!copy) return null;

  return (
    <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-line bg-bg/80 px-3 py-1.5 backdrop-blur-sm">
      <span className="relative flex h-1.5 w-1.5">
        <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
      </span>
      <span className="font-mono text-[10px] tracking-widest text-fg uppercase">
        {copy}
      </span>
    </div>
  );
}

---
title: PPT Coach, content generation and the media processing pipeline
topics: [ppt coach, pitch partner, ppt to video, result processing, ffmpeg, puppeteer, pdf, watermark, speaker notes, media pipeline]
repo: mple-result-processing, mple-nestjs (src/bot, src/presentation-v2, src/audio/openaiSTT.gateway.ts)
---

# PPT Coach and the media pipeline

## What the PPT Coach is

An employee presents a slide deck to an AI, out loud, and gets coached on it. The AI has
read the deck — including the speaker notes — knows what should be covered on each slide,
asks questions, and scores the delivery. Internally this is the "bot" module in
`mple-nestjs` (`src/bot`, 28 commits) plus `src/audio/openaiSTT.gateway.ts` (~3,480 lines),
with the heavy media work in `mple-result-processing`.

A sibling feature, **Pitch Partner**, uses the same OpenAI STT gateway for sales pitch
practice, with accent support and its own token tracking.

## Coach v2 (June–August 2026)

Most of Dhruv's `mple-result-processing` commits are here:

- **Per-slide question generation** restricted to relevant slides only (Aug 2026) —
  generating questions for a title slide or a thank-you slide is noise.
- **Ideal answers** generated per question (June 2026) and fed into the coach's prompt
  while training it, so scoring has a reference.
- **Full explanation** mode (Aug 2026) — the coach explains the slide in full rather than
  only probing.
- **Multi-select questions** (July 2026).
- A fix for the coach **reading its own instructions aloud** (Aug 2026) — system
  instructions were leaking into spoken output.
- **Speaker notes extraction** fixed (April 2026), reverted the same day, then redone.
- A new coach report UI (June 2026), added then reverted then removed — the old report
  won.
- Coverage percentage removed from bot and coach reports (Feb–June 2026) across all three
  repos — a metric that turned out to mislead.

## PPT-to-video generation

Slides become a narrated video with an AI presenter. Dhruv's contributions:

- Language selection surfaced through generation (Dec 2025) and a module PPT video created
  as part of "generate with AI" (Jan 2026).
- **Batched intro translation** (Aug 2026) — translating intros one call at a time was
  slow; batching cut it down.
- A "screechy noise" intro bug fixed (March 2026).
- Token tracking on generation (March 2026).
- New avatars, backgrounds and characters for specific customers (Cipla Vitalis,
  Pantaloons).

## The media pipeline (`mple-result-processing`)

A separate NestJS service for work too slow or too heavy for the API process:

- **Transcription chunking for Chirp** (Feb 2026) — deliberately relocated here from
  `mple-nestjs` so long jobs don't block API workers.
- **AI watermarking** (July 2026) — `ai-content-watermark.svg` composited onto generated
  media, then optimized because the naive overlay was slow, with a build-path fix for the
  asset in the compiled bundle.
- **PDF result generation** via Puppeteer, with technical internals stripped out of
  customer-facing PDFs (June 2026).
- Subtitle generation and sync, FFmpeg audio/video syncing, thumbnails.
- **URL as a knowledge-base source in Vertex RAG** (July 2026) — extending knowledge-base
  ingestion beyond uploaded documents to arbitrary URLs.

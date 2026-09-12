---
title: Speech, transcription and multilingual support
topics: [tts, stt, chirp, google speech, azure, whisper, languages, multilingual, transcription, ssml, pronunciation, i18n]
repo: mple-nestjs (src/audio, src/ai-examiner, src/ttsVoices.ts), mple-frontend, mple-admin
---

# Speech, transcription and languages

The platform's customers are Indian and Southeast Asian enterprises. Multilingual is not a
nice-to-have; a pharma rep in Assam does not roleplay in American English.

## Languages shipped

Over the year Dhruv added: Assamese, Punjabi (May 2026), Filipino (April 2026, for
HeyGen), Vietnamese, Chinese (March 2026 — "chinese voices not visible resolved"), Sri
Lankan locale support (Sept 2026), plus the Indian language set. Every addition is a
three-repo change: voice IDs and language lists in `mple-admin`
(`src/helper/ttsVoices.ts`, `helperFnc.ts`), constants and helpers in `mple-frontend`,
and TTS/model config in `mple-nestjs` (`src/ttsVoices.ts`, `src/helpers.ts`).

Google **Chirp** voices were added in batches, most recently Aug 2026 ("new google chirp
voices added" — landed simultaneously in all three repos, which is the signature of this
kind of change).

## Language as an organization setting

March 2026: language selection moved from a per-user toggle to an organization setting,
with a `LanguageSwitcher` component whose visibility depends on that setting. The switcher
was removed from the header and moved into the footer layout. Platform UI strings and
training content were internationalized separately ("platform multilingual" then
"trainings multilingual", 16–17 March 2026, followed by "remaining pages translated").
Language options in admin were made draggable so an org could set display *order*, not
just membership — a small thing that took three attempts to land (May–June 2026).

## Transcription

- **Live transcription** comes from the Gemini/Vertex Live API itself, buffered in the
  session wrapper as `user_transcript_partial`/`final`.
- **Google Chirp** for post-hoc regeneration when the live transcript is poor (Feb 2026),
  with **chunking** because Chirp has input-length limits. Chunking was first implemented
  in `mple-nestjs`, then deliberately **moved to `mple-result-processing`** (19 Feb 2026)
  so long transcription jobs wouldn't block the API process — a clean separation of
  synchronous API work from batch media work.
- **Enhanced transcripts.** An LLM pass cleans up the raw transcript, and April 2026 work
  made roleplay *evaluation* consume the enhanced transcript rather than the raw one, so
  scoring isn't penalizing ASR errors. Exposed as an admin toggle ("transcript enhance
  option added", Feb 2026).
- **OpenAI STT** (`src/audio/openaiSTT.gateway.ts`, ~3,480 lines) powers the "Pitch
  Partner" / PPT coach path, which is a different interaction shape from roleplay.
- **Azure** transcription had its own browser subtitle sync and rate-limit issues, handled
  in `mple-result-processing`.

## Pronunciation and prosody

`src/audio/pronunciation-mapper.ts` maps brand names, drug names and company-specific
vocabulary to phonetic forms the TTS engines say correctly. **SSML** was applied for
Google voices (May 2026) for control over pauses and emphasis. An Indian-accent bug was
fixed at the prompt level in May 2026.

## Timestamps

A recurring correctness problem: the timestamps recorded for "user started speaking" and
"AI started speaking" drive the session duration shown in reports and the billing
minutes. Three separate fixes — April 2026 ("userStartTimestamp added in transcription",
"fixing timestamp update in DB for gemini session"), July 2026 ("user speak and AI speak
timestamp issue fixed", landed in both `mple-nestjs` and `mple-frontend`; "timestamp fix
for old flow"). The root cause was that Gemini's own `speech_started` VAD event fires late
— same tick as the transcript — so it is useless as a start-of-speech timestamp. The
wrapper emits a separate `user_audio_started` event on the first user audio chunk instead,
which is the true start.

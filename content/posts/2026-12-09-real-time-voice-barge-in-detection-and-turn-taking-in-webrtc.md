---
title: Real-time voice barge-in detection and turn-taking in WebRTC
description: Build natural, interruptible voice AI agents over WebRTC using Silero VAD, echo cancellation, and semantic turn-taking detection.
date: 2026-12-09
tags: voice-ai, webrtc, real-time
---
Nothing exposes a clunky voice bot faster than talking over the caller—or forcing the caller to wait silently while the bot finishes a 20-second monologue after they already said "Wait, I meant Tuesday." Natural human conversation relies on instant **barge-in** (interruption handling) and accurate **turn-taking**.

Achieving this in production requires tight coordination between WebRTC audio transport, Voice Activity Detection (VAD), and streaming TTS cancellation.

## Separating echo from real user speech

Before a voice agent can allow interruptions, it must distinguish between the caller's voice and its own synthesized audio playing through the caller's speaker:

- **Acoustic Echo Cancellation (AEC):** Always enable WebRTC's built-in AEC (`echoCancellation: true`) in browser and mobile clients so outbound bot audio is subtracted from the microphone feed.
- **Lightweight neural VAD (Silero VAD):** Run frame-level VAD (every 20–30ms) on the incoming audio stream inside your Pipecat or LiveKit worker. Wait for a short speech-onset threshold (e.g., 150–200ms of sustained speech) before triggering barge-in so brief coughs or background clicks do not cut off the bot.

## Instant cancellation across the pipeline

The moment genuine barge-in is detected, every downstream stage must abort cleanly in under 50ms:

1. **Flush the outbound WebRTC audio buffer** immediately so the caller hears silence right away.
2. **Cancel the active TTS stream** and **abort the LLM token generation** request to save compute and token spend.
3. **Truncate the assistant's unsent transcript** in conversation history to only the words actually spoken before interruption, keeping memory accurate.

## Smart turn-taking beyond fixed silence timers

Waiting a fixed 800ms of silence after every user utterance feels sluggish—yet cutting off at 300ms interrupts callers mid-thought ("My account number is... uh... 4491").

- **Semantic endpointing:** Pair VAD silence detection with a tiny fast classifier (or punctuation/prosody check) that predicts whether an utterance is syntactically complete (`"Yes, book it"` vs `"Let me check my..."`).
- **Dynamic timeout:** Respond in ~250ms when the phrase is clearly complete, and extend patience to ~900ms when the caller pauses mid-clause.

## Takeaway

Great voice AI feels effortless because turn-taking and interruptions happen at human speed. By pairing WebRTC echo cancellation, fast Silero VAD, instant pipeline cancellation, and semantic endpointing, voice agents hold fluid, natural conversations without talking over users.

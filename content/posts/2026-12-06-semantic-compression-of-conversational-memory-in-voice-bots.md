---
title: Semantic compression of conversational memory in voice bots
description: Keep voice AI agents fast and coherent over long calls using rolling semantic memory compression, structured slot state, and turn pruning.
date: 2026-12-06
tags: voice-ai, memory, llm
---
A voice AI sales or support call often runs 5 to 15 minutes—generating dozens of back-and-forth turns, filler acknowledgments, and corrected details. Sending the entire raw transcript on every turn inflates prompt tokens, slows down Time-to-First-Token (TTFT), and breaks the sub-500ms conversational rhythm users expect on the phone.

**Semantic compression** preserves what matters—user intent, verified facts, and open questions—while keeping the active LLM context small and fast.

## Why naive sliding windows fail in voice calls

Simply keeping the "last 6 turns" loses critical facts shared at the start of the call (such as the caller's name, budget, or appointment preference). Conversely, keeping all turns pushes prefill latency past 1 second and distracts the model with stale small talk.

## A three-tier voice memory architecture

Production voice agents split conversational memory into three compact layers:

1. **Structured slot state (JSON):** Track confirmed entities (`caller_name`, `preferred_date`, `product_interest`, `objections`) as a tiny key-value state object updated incrementally.
2. **Rolling semantic summary:** Every 6–8 turns, an asynchronous background worker compresses older turns into a 3–5 bullet summary of decisions and context, never blocking the live audio loop.
3. **Verbatim recent window:** Keep only the last 3–4 raw user/assistant turns verbatim so the model maintains natural phrasing, tone, and immediate pronoun references.

```python
# Compact prompt payload sent on each real-time voice turn
def build_voice_context(slots: dict, rolling_summary: str, recent_turns: list[dict]):
    return [
        {"role": "system", "content": VOICE_SYSTEM_PROMPT},
        {
            "role": "system",
            "content": f"Confirmed facts: {slots}\nEarlier call summary: {rolling_summary}",
        },
        *recent_turns[-6:],  # Last 3 user+assistant exchanges verbatim
    ]
```

## Keeping compression invisible to the caller

- **Run summarization off the critical path:** Trigger the summary update right after the assistant finishes speaking, using a fast lightweight model, so the next user turn experiences zero added delay.
- **Preserve numeric and ID precision:** Never let a summarizer paraphrase phone numbers, order IDs, or dates—always keep exact values in the structured slot state.

## Takeaway

Fast voice AI requires disciplined context budgets. By combining structured slot state, asynchronous rolling summaries, and a tight verbatim window, voice bots stay coherent across long calls while maintaining snappy, human-like response latency.

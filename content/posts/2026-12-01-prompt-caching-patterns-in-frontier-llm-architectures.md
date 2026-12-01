---
title: Prompt caching patterns in frontier LLM architectures
description: Cut LLM API costs by up to 90% and reduce Time-to-First-Token using prefix prompt caching, KV-cache reuse, and stable prompt ordering.
date: 2026-12-01
tags: llm, prompt-caching, cost-optimization
---
Modern AI agents, coding assistants, and RAG applications send massive prompts on every turn—often repeating thousands of tokens of system instructions, tool schemas, and retrieved documentation across consecutive API calls. Recomputing the prefill attention keys and values (KV cache) for that identical prefix on every request wastes both money and Time-to-First-Token (TTFT).

**Prompt caching** solves this by persisting the computed KV-cache state of static prompt prefixes across requests—cutting input token costs by 50%–90% and slashing prefill latency.

## How prefix prompt caching works

Both frontier API providers (Anthropic, OpenAI, Google Gemini) and self-hosted engines (vLLM Automatic Prefix Caching, SGLang RadixAttention) rely on **exact prefix matching**:

1. **Hash-based block lookup:** The prompt is split into fixed token blocks (e.g., 16 or 64 tokens per block) or matched via a radix tree.
2. **Cache hit on matching prefix:** As long as the leading tokens match byte-for-byte with a recently processed request, the engine loads the cached KV tensors instead of running prefill compute from scratch.
3. **Cache miss on divergence:** The moment **even one token** changes (for example, a timestamp injected at the top of a system prompt), every subsequent block in the prompt misses the cache and must be recomputed.

```text
[ System Prompt ] + [ Tool Schemas ] + [ Static Docs ] + [ User Query ]
|<-------------- Cached Prefix (90% cheaper, ~0ms prefill) ------------->|  |<-- Computed -->|
```

## Designing cache-friendly prompt layouts

Getting high cache hit rates requires structuring prompts strictly from **most static** to **most dynamic**:

- **Never put volatile variables at the top:** Injecting `Current time: 2026-12-01 16:59:02` or a random `request_id` in line 1 of your system prompt invalidates the entire cache on every call. Move timestamps and user-specific metadata to the end of the prompt.
- **Keep tool definitions deterministic:** Sort JSON tool schemas and enum lists alphabetically so serialization order never fluctuates between deployments.
- **Append-only conversation history:** In multi-turn agents, append new tool results and assistant messages to the end of the `messages` array rather than rewriting or summarizing earlier turns on every step.
- **Group shared knowledge bases:** In multi-tenant RAG or document QA, place shared policy manuals or codebase context before per-user instructions.

```python
# Cache-friendly message ordering (static prefix first, dynamic tail last)
messages = [
    {
        "role": "system",
        "content": [
            {
                "type": "text",
                "text": STATIC_SYSTEM_INSTRUCTIONS + TOOL_DOCUMENTATION,
                "cache_control": {"type": "ephemeral"},  # Explicit breakpoint
            }
        ],
    },
    # Append-only conversation turns stay stable across agent loops
    *conversation_history,
    {
        "role": "user",
        "content": f"[Timestamp: {now_iso}]\n{latest_user_query}",
    },
]
```

## Prompt caching vs semantic caching

Teams often confuse these two complementary layers:

- **Semantic caching** (using vector similarity on user queries) returns an entire saved response when two users ask nearly identical questions.
- **Prompt caching** operates inside the model's KV cache on shared **prefixes**, even when every user query at the end is completely unique—making it ideal for multi-turn agents and long-context workflows.

## Takeaway

Prompt caching is one of the highest-ROI optimizations in production LLM engineering. By enforcing strict static-to-dynamic prompt ordering, keeping tool schemas deterministic, and preserving append-only agent histories, you cut prefill latency and reduce token spend without changing model quality.

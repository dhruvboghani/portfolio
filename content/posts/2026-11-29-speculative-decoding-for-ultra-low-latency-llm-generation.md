---
title: Speculative decoding for ultra-low latency LLM generation
description: How speculative decoding cuts LLM generation latency by 2x to 3x without altering output quality using draft models and parallel token verification.
date: 2026-11-29
tags: llm-serving, inference, latency
---
Auto-regressive language models generate text one token at a time. Each token requires loading tens of gigabytes of model weights from GPU high-bandwidth memory (HBM) into SRAM—making decoding strictly **memory-bandwidth bound**, not compute bound. As a result, a 70B model often takes nearly the same wall-clock time to process 1 token as it does to verify 6 tokens in parallel.

**Speculative decoding** exploits this hardware asymmetry to cut generation latency by 2x to 3x while guaranteeing the exact same output distribution as the target model.

## How draft-and-verify works

Instead of running the massive target model on every single token step, speculative decoding pairs it with a fast, lightweight **draft mechanism**:

1. **Drafting ($K$ tokens):** A small draft model (for example, a 1B or 8B model, or a lightweight Medusa/EAGLE head) autoregressively proposes $K$ candidate tokens (typically $K = 4$ to $8$).
2. **Parallel verification:** The large target model runs a **single forward pass** over the prompt plus all $K$ candidate tokens simultaneously, computing exact target probabilities for every position in parallel.
3. **Rejection sampling:** Starting from the first drafted token, each token is accepted if the target distribution agrees (or via lossless speculative sampling). At the first mismatch, remaining draft tokens are discarded and a corrected token is sampled from the target distribution.

```text
Draft Model (fast):   predicts  [t1, t2, t3, t4, t5]  (5 tiny steps)
                                       │
                                       ▼
Target Model (70B):   verifies  [t1, t2, t3, t4, t5]  in 1 parallel pass
                                  ✓   ✓   ✓   ✗
Result:               accepts [t1, t2, t3] + samples corrected [t4'] -> 4 tokens in 1 step!
```

## Choosing a drafting strategy

Production inference engines like vLLM, SGLang, and TensorRT-LLM support multiple drafting approaches depending on your workload:

- **Separate draft model:** Pair models from the same family and tokenizer (such as Llama-3.2-1B drafting for Llama-3.3-70B). Simple to configure, though it requires extra VRAM for the draft model and its KV cache.
- **EAGLE / Medusa heads:** Train lightweight prediction heads directly on top of the target model's hidden states. This avoids managing a second standalone model and often achieves higher token acceptance rates.
- **Prompt-lookup / N-gram drafting:** For RAG, code editing, and summarization—where large spans of text repeat verbatim from the input prompt—matching N-grams from the context requires **zero** draft model overhead and yields huge speedups.

```python
from vllm import LLM, SamplingParams

# Speculative decoding in vLLM using a smaller draft model
llm = LLM(
    model="meta-llama/Llama-3.3-70B-Instruct",
    speculative_model="meta-llama/Llama-3.2-1B-Instruct",
    num_speculative_tokens=5,
    tensor_parallel_size=4,
)

outputs = llm.generate(
    ["Summarize the following Apache Iceberg snapshot diff..."],
    SamplingParams(temperature=0.0, max_tokens=256),
)
```

## When speculative decoding helps (and when it does not)

Speculative decoding is not a universal win under every traffic pattern:

- **Best at low-to-medium concurrency:** When GPU arithmetic intensity is low, verifying $K$ tokens in parallel is nearly free. Real-time voice agents and interactive coding assistants see massive Time-Per-Output-Token (TPOT) gains.
- **Diminishing returns at huge batch sizes:** At very high batch sizes (e.g., 128+ concurrent sequences), the GPU becomes compute-bound during verification, so extra draft tokens can actually slow down throughput.
- **Tokenizer alignment matters:** Draft and target models must share the exact same vocabulary and tokenization behavior for clean verification.

## Takeaway

Speculative decoding delivers lossless speedups by shifting LLM decoding from sequential memory-bound steps to parallel verification. For latency-sensitive interactive AI applications—especially voice bots, copilots, and RAG summarization—it is one of the highest-leverage optimizations available without sacrificing output quality.

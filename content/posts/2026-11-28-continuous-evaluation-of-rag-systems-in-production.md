---
title: Continuous evaluation of RAG systems in production
description: How to build automated, continuous evaluation pipelines for production RAG systems using LLM-as-a-judge, retrieval metrics, and drift alerts.
date: 2026-11-28
tags: rag, evaluation, llmops
---
Most Retrieval-Augmented Generation (RAG) systems launch with a static golden dataset evaluated once before deployment. Weeks later, silently failing ingestion jobs, stale embeddings, or subtle prompt edits degrade answer quality—and nobody notices until users stop trusting the assistant.

Continuous evaluation treats RAG quality like service uptime: every retrieval and generation trace is sampled, scored automatically, and tracked over time.

## Why offline-only RAG testing falls short

Pre-release benchmarks catch obvious regressions, but production traffic introduces failure modes that static test suites miss:

- **Corpus and embedding drift:** New documents arrive with different formatting (tables, scanned PDFs, nested JSON), causing chunkers to split key facts across boundaries.
- **Query distribution shifts:** Real users ask multi-hop, ambiguous, or domain-jargon questions that rarely appear in curated QA pairs.
- **Silent pipeline regressions:** Updating an embedding model, changing top-$k$, or tweaking a reranker threshold can hurt recall on edge-case queries without breaking unit tests.

## The RAG triad in live telemetry

Instead of waiting for human labels on every conversation, continuous evaluation scores production traces asynchronously along three dimensions:

1. **Context Relevance:** Did the retriever fetch chunks that actually contain the information needed to answer the query?
2. **Faithfulness (Groundedness):** Is every factual claim in the generated response directly supported by the retrieved context, or did the model hallucinate?
3. **Answer Relevance:** Did the final response directly address the user's intent without evasive boilerplate?

```python
# Asynchronous trace evaluator triggered from production logs
def evaluate_rag_trace(query: str, chunks: list[str], answer: str, judge_llm) -> dict:
    context = "\n---\n".join(chunks)

    faithfulness = judge_llm.score(
        rubric="Score 0-1: Are all claims in the answer supported by the context?",
        inputs={"context": context, "answer": answer},
    )
    context_relevance = judge_llm.score(
        rubric="Score 0-1: How useful are the retrieved chunks for answering the query?",
        inputs={"query": query, "context": context},
    )
    return {
        "faithfulness": faithfulness,
        "context_relevance": context_relevance,
        "hallucination_risk": faithfulness < 0.75,
    }
```

## Designing a scalable feedback loop

Evaluating 100% of production traffic with a frontier LLM judge can get expensive. A tiered architecture keeps costs predictable:

- **Deterministic checks on 100% of traffic:** Verify citation format, empty-retrieval fallbacks, latency budgets, and PII leakage on every request in real time.
- **Stratified sampling for LLM-as-a-judge:** Score 5%–10% of normal traffic plus 100% of thumbs-down responses, low-similarity retrievals, and fallback triggers.
- **Calibrate judges against human review:** Periodically audit 50–100 judge scores with domain experts so prompt changes in the judge model do not skew your baseline metrics.
- **Promote failures to regression suites:** Any trace scoring below threshold automatically enters a curated CI dataset that blocks future prompt or chunking deploys.

## Takeaway

Production RAG reliability depends on continuous observability, not one-time benchmarks. By sampling live traces, scoring retrieval and faithfulness asynchronously, and feeding low-scoring examples back into CI regression tests, teams catch quality regressions before users abandon the product.

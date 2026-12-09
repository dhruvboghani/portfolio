---
title: Agentic tool calling with OpenAPI specs and validation
description: How to connect AI agents to real enterprise APIs safely using OpenAPI specs, strict JSON Schema validation, and RBAC permission guards.
date: 2026-12-05
tags: ai-agents, openapi, tool-calling
---
An AI agent becomes genuinely useful when it stops merely answering questions and starts executing real actions—fetching an invoice, updating a CRM deal stage, or scheduling a service appointment. Yet hand-writing dozens of brittle tool wrappers duplicates documentation and invites malformed parameters.

Generating agent tools directly from **OpenAPI specifications** paired with **strict runtime validation** gives agents accurate contracts while protecting backend APIs from hallucinated payloads.

## Turning OpenAPI specs into clean LLM tools

Raw OpenAPI files are often too verbose for an LLM context window—filled with internal headers, pagination boilerplate, and deeply nested `$ref` objects. A thin compiler step makes them agent-ready:

- **Filter to safe endpoints:** Expose only explicitly allowlisted `operationId` routes (for instance, `get_invoice` and `create_ticket`, never bulk `DELETE` admin endpoints).
- **Dereference and flatten schemas:** Resolve `$ref` pointers into clean, self-contained JSON Schemas with clear `description` strings so the model knows exact parameter formats (like `YYYY-MM-DD` dates or enum values).
- **Separate read vs write tools:** Tag mutating endpoints (`POST`, `PUT`, `PATCH`) so the agent runtime can enforce confirmation prompts before executing state changes.

```python
from pydantic import BaseModel, Field, ValidationError

class CreateQuoteInput(BaseModel):
    customer_id: str = Field(pattern=r"^CUST-[0-9]{5}$")
    currency: str = Field(pattern=r"^(INR|USD|EUR)$")
    discount_pct: float = Field(ge=0.0, le=20.0)

def execute_tool(raw_args: dict, user_role: str):
    if user_role not in {"sales_rep", "admin"}:
        return {"error": "Permission denied for quote creation."}
    try:
        validated = CreateQuoteInput(**raw_args)
    except ValidationError as err:
        # Return structured validation feedback so the LLM can self-correct
        return {"error": "Invalid parameters", "details": err.errors()}
    return erp_client.create_quote(validated.model_dump())
```

## Defense-in-depth validation at execution time

Never trust an LLM's JSON output blindly, even with structured decoding enabled:

- **Re-validate with Pydantic/JSON Schema:** Enforce numeric bounds, regex patterns, and enum constraints before touching any downstream service.
- **Return actionable errors:** When validation fails, send the exact field error back to the agent as a tool response—frontier models self-correct immediately on the next turn.
- **Enforce user-scoped auth:** Pass the authenticated caller's OAuth token or RBAC role into every tool call so the agent can never access records outside the user's tenant or permission scope.

## Takeaway

OpenAPI specs provide a single source of truth for both backend services and AI agent tool definitions. By curating safe endpoints, validating arguments strictly at runtime, and enforcing user-level authorization, teams ship reliable tool-calling agents without opening security gaps.

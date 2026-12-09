---
title: Row-level security in PostgreSQL and pgvector
description: Enforce ironclad multi-tenant data and vector search isolation in SaaS apps using PostgreSQL Row-Level Security (RLS) and pgvector HNSW indexes.
date: 2026-12-08
tags: postgresql, pgvector, multi-tenant
---
In a multi-tenant AI SaaS application, leaking one customer's document chunk into another customer's RAG answer is a catastrophic security failure. Relying solely on developers remembering to append `WHERE tenant_id = $1` to every SQL query and vector search eventually leads to a missed filter during a refactor.

PostgreSQL **Row-Level Security (RLS)** pushes tenant isolation directly into the database engine—protecting relational tables and `pgvector` similarity queries alike.

## Enforcing tenant boundaries inside PostgreSQL

With RLS enabled, PostgreSQL automatically injects your tenant predicate into every `SELECT`, `INSERT`, `UPDATE`, and `DELETE`, regardless of which ORM or raw SQL query runs:

```sql
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON document_chunks
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true)::uuid);
```

At the start of each HTTP request or database transaction, your API middleware sets the session variable safely inside a transaction:

```sql
BEGIN;
SET LOCAL app.current_tenant_id = '9f8e7d6c-5b4a-3210-fedc-ba9876543210';
-- Every query and pgvector search below is strictly scoped to this tenant
SELECT id, content, embedding <=> $1 AS distance
FROM document_chunks
ORDER BY embedding <=> $1
LIMIT 5;
COMMIT;
```

## Avoiding pgvector HNSW filtering pitfalls

Combining `tenant_id` filters with `pgvector` HNSW indexes introduces a classic performance trap: if an HNSW index scans the top 40 global nearest neighbors first and *then* applies RLS, a small tenant might receive zero results!

- **Enable iterative index scans (`pgvector 0.8+`):** Set `SET LOCAL hnsw.iterative_scan = strict_order;` so PostgreSQL continues traversing the HNSW graph until `LIMIT k` tenant-matching rows are found.
- **Use `SET LOCAL` with connection poolers:** Always pair `SET LOCAL` with explicit transaction blocks when using PgBouncer in transaction pooling mode so tenant context never bleeds across pooled connections.

## Takeaway

Database-enforced Row-Level Security makes multi-tenant isolation a structural guarantee rather than a coding convention. Combined with `SET LOCAL` transaction scoping and `pgvector` iterative scans, teams get fast, leak-proof vector search in a single PostgreSQL cluster.

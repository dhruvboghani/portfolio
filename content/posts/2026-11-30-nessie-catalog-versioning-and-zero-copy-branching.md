---
title: Nessie catalog versioning and zero-copy branching
description: How Project Nessie brings Git-like branches, tags, and multi-table atomic commits to Apache Iceberg data lakehouses without copying data.
date: 2026-11-30
tags: lakehouse, iceberg, data-engineering
---
In software engineering, nobody tests risky schema migrations directly on `main`. You create a branch, run tests in isolation, verify the result, and merge atomically. Yet in most data lakes, ETL pipelines still overwrite production tables in place—or copy terabytes of Parquet files into separate staging buckets just to test a job safely.

**Project Nessie** solves this by bringing Git-like version control—branches, tags, and atomic multi-table commits—directly to Apache Iceberg catalogs with **zero data duplication**.

## How zero-copy branching works

Nessie does not copy underlying Parquet data files when you create a branch. Instead, it versions the **metadata pointers** to Iceberg table snapshots:

- **Branches (`main`, `dev/etl-fix`):** A branch is just a mutable pointer to a commit hash in Nessie's catalog store. Creating a branch takes milliseconds and consumes zero extra object storage.
- **Copy-on-write metadata:** When a Spark or Flink job writes new data on `dev/etl-fix`, only the new Parquet files and Iceberg manifest metadata are written. Production queries reading `main` continue seeing the untouched snapshot.
- **Tags (`release-2026-11`):** Immutable pointers to exact historical commits across your entire catalog—ideal for reproducible ML training runs and financial audits.

```text
main       ──► Commit #42 (orders@snap10, users@snap05)
                 │
                 └── branch: feat/backfill
                       └──► Commit #43 (orders@snap11, users@snap05)
                            [Zero copies of untouched Parquet files]
```

## Multi-table atomic transactions

A common pain point in data engineering is cross-table consistency. If an ETL pipeline updates `orders_silver` and fails before updating `revenue_daily`, downstream BI dashboards show mismatched numbers.

With Nessie, an entire ingestion batch can run on an isolated ETL branch:

1. **Create a branch** (`etl/daily-2026-11-30`) from `main`.
2. **Run transforms** across `orders`, `line_items`, and `revenue_daily`.
3. **Run data quality checks** (row counts, null checks, schema assertions) directly against the branch.
4. **Fast-forward merge** into `main` only if every check passes—making all table updates visible simultaneously in a single atomic operation.

```sql
-- Using Spark SQL with Nessie Iceberg catalog
CREATE BRANCH IF NOT EXISTS etl_run_2026_11_30 IN nessie FROM main;
USE REFERENCE etl_run_2026_11_30 IN nessie;

-- Perform multi-table updates safely in isolation
INSERT INTO nessie.analytics.orders_clean
SELECT * FROM nessie.raw.orders_staging WHERE event_date = DATE '2026-11-30';

MERGE INTO nessie.analytics.daily_revenue t
USING nessie.analytics.orders_clean s ON t.day = s.event_date
WHEN MATCHED THEN UPDATE SET t.total = s.amount
WHEN NOT MATCHED THEN INSERT *;

-- Promote atomically after validation passes
MERGE BRANCH etl_run_2026_11_30 INTO main IN nessie;
```

## Reproducible ML and AI pipelines

Beyond ETL safety, Nessie branching pairs naturally with AI and ML workflows:

- **Reproducible training datasets:** Tag the exact catalog commit used to train a model or build a vector index (`tag: rag-index-v14`). Months later, you can re-query the exact feature tables as they existed at training time.
- **Safe experimentation:** Data scientists can branch production tables, run feature engineering experiments, and discard the branch cleanly without cluttering production schemas.

## Takeaway

Project Nessie transforms the data lakehouse catalog from a flat table registry into a versioned source of truth. By combining Apache Iceberg's snapshot isolation with Git-style zero-copy branches and atomic merges, teams eliminate broken intermediate states and expensive staging copies.

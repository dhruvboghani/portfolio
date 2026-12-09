---
title: Zero-downtime database migrations with Debezium and Kafka
description: How to migrate live production databases with zero downtime using Debezium Change Data Capture, Kafka dual-streaming, and shadow validation.
date: 2026-12-04
tags: cdc, debezium, kafka
---
Migrating a live transactional database—whether upgrading PostgreSQL major versions, splitting a monolith into microservices, or moving from on-premise MySQL to cloud Aurora—used to mean scheduling a painful midnight maintenance window. Even a 30-minute read-only freeze hurts revenue and SLAs.

Using **Debezium Change Data Capture (CDC)** with **Apache Kafka** (or Redpanda), teams can replicate historical snapshots and live row-level changes continuously, cutting over traffic in seconds with zero data loss.

## The four phases of a CDC migration

Instead of a risky "stop writes, dump, restore" cutover, a Debezium-backed migration runs as a controlled state machine:

1. **Snapshot + WAL streaming:** Debezium takes a consistent initial snapshot of the source database without locking tables, then seamlessly switches to tailing the database Write-Ahead Log (PostgreSQL `pgoutput` or MySQL binlog).
2. **Target sink hydration:** A Kafka Connect JDBC sink (or custom consumer) applies inserts, updates, and deletes idempotently into the new target database.
3. **Shadow verification:** Run automated row-count, checksum, and recent-record diff jobs between source and target until replication lag stays consistently under 100ms.
4. **Brief read-only switch & cutover:** Pause application writes for 2–5 seconds so the final tail of WAL events drains cleanly, flip the connection string to the new database, and resume writes.

```json
{
  "name": "orders-pg-migration-source",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "legacy-pg.internal",
    "database.dbname": "commerce",
    "slot.name": "debezium_migration_slot",
    "plugin.name": "pgoutput",
    "snapshot.mode": "initial",
    "topic.prefix": "mig_v1",
    "tombstones.on.delete": "true"
  }
}
```

## Critical gotchas to guard against

Production CDC migrations fail when subtle database mechanics are overlooked:

- **Replication slot disk bloat:** If Kafka Connect pauses or crashes while a PostgreSQL replication slot remains active, WAL segments accumulate on the primary disk. Set `max_slot_wal_keep_size` and alert on slot lag.
- **Missing primary keys:** Debezium requires primary keys (or `REPLICA IDENTITY FULL`) to emit deterministic delete and update keys for idempotent sinks.
- **Schema evolution order:** Apply additive DDL changes to the target schema before enabling them on the source, or use Avro/Protobuf with a Schema Registry to keep consumers compatible.

## Takeaway

Debezium and Kafka turn high-risk database cutovers into reversible, observable streaming pipelines. By validating live parity in shadow mode before flipping traffic, engineering teams eliminate long maintenance windows and sleep safely during major infrastructure upgrades.

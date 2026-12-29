# Slice 3 — Durable Storage Engine, Checksummed WAL & ACID Transactions

## Scope & Upstream Traceability
- **Commit**: `60ecacb5367523cd13217e86342047e25c557632` (`release/2026.11`)
- **Upstream Modules**:
  - `community/wal` (`TransactionLogFile.java`, `LogEntryWriter.java`, `LogEntryReader.java`)
  - `community/io` (`FileSystemAbstraction.java`, `PageCache.java`)
  - `community/record-storage-engine` (`RecordStorageEngine.java`, `Command.java`)
  - `community/lock` (`LockManager.java`, `ResourceTypes.java`)
  - `community/kernel` (`KernelTransactionImplementation.java`, `TransactionCommitProcess.java`)
- **Graphify Hubs**: `FileSystemAbstraction` (828 edges), `PageCursor` (903), `CursorContext` (1,593), `MemoryTracker` (1,893).
- **Target Blood Modules**: `blood/src/adapters/wal.blood`, `blood/src/adapters/storage.blood`, `blood/src/adapters/tx.blood`.
- **Effects**: `needs { std.sys.Fs, std.sys.Clock }`, `fails { NeoError, std.sys.IoError }`.

---

## Mandatory Java Blind-Spot Audit (Slice 3)
1. **Atomic Crash-Safe Commit Ordering**:
   - Neo4j writes full transaction command records plus a commit marker (with checksum) to the WAL BEFORE acknowledging commit to the caller.
   - On recovery, any trailing partial/uncommitted or corrupted-checksum WAL record MUST be safely truncated/ignored without corrupting prior committed transactions.
2. **Rollback Isolation**:
   - Uncommitted mutations MUST never become visible to committed state if a transaction rolls back or fails mid-statement (e.g., constraint violation on the 2nd `CREATE` rolls back the 1st `CREATE`).
3. **Resource Ownership & Linear Cleanup**:
   - Replaces Java `try-with-resources` / `AutoCloseable` with Blood `defer` / linear `Fd` handling so file descriptors never leak on error paths.
4. **Deterministic Testing (Zero Flaky Sleeps / Zero Real Disk Needed in Unit Tests)**:
   - Unit and fault-injection tests run against `provide { std.sys.MemFs, std.sys.Clock.Fixed }` and a fault-injecting storage test harness that simulates torn writes and mid-commit I/O failures.
   - The ACID transaction & WAL recovery state machine is formally checked using `pkg/verify` (`verify.spec<TxModel, TxState, TxAction>` -> `verify.Proof.Proved`).

---

## Binary WAL Record Format

Every committed transaction is appended to `<data_dir>/neostore.transaction.db` as a self-framing record:

```text
[magic: 4B = "N4BL"]
[version: u16 BE = 1]
[tx_id: u64 BE]
[timestamp_ms: u64 BE]
[payload_len: u32 BE]
[payload: UTF-8 JSON command batch (CreateNode, DeleteNode, SetNodeProp, AddLabel, RemoveLabel, CreateRel, DeleteRel, SetRelProp, CreateIndex, DropIndex, CreateConstraint, DropConstraint)]
[crc32: u32 BE over header+payload]
```

Checkpointing atomically writes `<data_dir>/neostore.snapshot.tmp` -> renames/replaces `<data_dir>/neostore.snapshot.json` and records the checkpoint `tx_id`, allowing fast startup by loading snapshot + replaying only WAL records with `tx_id > snapshot.last_tx_id`.

---

## Behavioral Requirements

- **REQ-WAL-001**: `wal.encode_record` / `wal.decode_stream` MUST frame every committed transaction with magic `"N4BL"`, monotonically increasing `tx_id`, timestamp, payload length, and CRC32 checksum.
- **REQ-WAL-002**: WAL recovery (`storage.open_or_recover`) MUST load the latest valid snapshot (if present) and deterministically replay all valid committed WAL records in `tx_id` order, safely stopping before any torn tail or checksum mismatch.
- **REQ-WAL-003**: A failed I/O write during WAL append MUST leave the in-memory `GraphStore` unchanged (no partial committed state) and return a typed `NeoError` (`Neo.DatabaseError.Transaction.TransactionCommitFailed`).
- **REQ-TX-001**: Explicit transactions (`BEGIN` -> multiple statements -> `COMMIT` / `ROLLBACK`) MUST buffer mutations against a transaction working snapshot so `ROLLBACK` or any statement error discards all uncommitted mutations atomically.
- **REQ-TX-002**: Auto-commit statements MUST execute inside an implicit single-statement transaction that commits to WAL on success and rolls back completely on any error (including constraint violations).
- **REQ-TX-003**: Concurrency locking MUST prevent write-write conflicts via deterministic lock acquisition ordering (no deadlocks), verified with `pkg/verify` finite state-space model checking.
- **REQ-TX-004**: Checkpointing (`storage.checkpoint`) MUST write a complete durable snapshot such that subsequent restarts recover identical graph state, schema constraints/indexes, and next entity IDs.

---

## Acceptance Criteria & Fixture Mapping
- `REQ-WAL-001..003` -> `fixtures/io/wal_recovery_and_torn_tail.json`
- `REQ-TX-001..004` -> `fixtures/db/tx_acid_rollback.json`, `blood/tests/slice03_storage_verify_test.blood` (`pkg/verify` proof)

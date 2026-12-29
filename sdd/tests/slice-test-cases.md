# Structured Per-Slice Test Case Specifications

## Slice 1 — Values, Schema, Config & GQL Errors (`src/core/values_tests.blood`)
- `TC-VAL-001`: Construct and inspect all `CypherValue` variants (`Null`, `Bool`, `Int`, `Float`, `Str`, `Bytes`, `List`, `Map`, `Node`, `Relationship`, `Path`).
- `TC-VAL-002`: Golden 3-valued equality matrix (`null = null -> Undefined`, `42 = 42.0 -> True`, `42 = "42" -> False`, `NaN = NaN -> False`, `[1, null] = [1, 2] -> False`, `[1, null] = [1, null] -> Undefined`).
- `TC-VAL-003`: Neo4j `ORDER BY` total ordering (`Map < Node < Rel < List < Path < Str < Bool < Number < Null`, `NaN` last among numbers).
- `TC-VAL-004`: Kleene 3-valued logic (`and3`, `or3`, `not3`, `xor3`).
- `TC-VAL-005`: Element ID v1 formatting (`4:<uuid>:<id>`).
- `TC-VAL-006`: JSON serialization matching `Fieldnames.java`.
- `TC-PROP-VAL-001` (`std.Tape`): Antisymmetry and transitivity of `cypher_cmp` over generated `CypherValue` pairs; symmetry of `cypher_eq`.
- `TC-SCH-001..002`: Token registry monotonicity and schema index/constraint uniqueness + idempotency.
- `TC-CFG-001`: `neo4j.conf` parsing with comments, defaults, and `Port` refinement (`Port.check(0) == .None`, `Port.check(7687) == .Some(...)`).
- `TC-ERR-001`: Neo4j legacy code + GQL 5-char status code formatting.

## Slice 2 — Property Graph, Indexes & Cypher (`src/core/cypher_tests.blood`)
- `TC-GRP-001..004`: Index-free adjacency CRUD, `DELETE` constraint error vs `DETACH DELETE`, uniqueness constraint enforcement, BFS `shortestPath` & variable-length path relationship isomorphism.
- `TC-CYP-001..008`: Movies graph creation & matching, `WHERE` 3-valued filters, `OPTIONAL MATCH`, `WITH`/`ORDER BY`/`SKIP`/`LIMIT`, `MERGE` (`ON CREATE SET`/`ON MATCH SET`), `SET`/`REMOVE` (including `null` removal), `UNWIND`/`UNION`, aggregations (`count`, `sum`, `avg`, `min`, `max`, `collect`), parameters (`$name`), schema DDL (`CREATE/DROP INDEX & CONSTRAINT`), `EXPLAIN`.

## Slice 3 — Storage, WAL & ACID Transactions (`src/adapters/storage_tests.blood`)
- `TC-WAL-001..003`: WAL encode/decode round-trip, CRC32 corruption detection, torn-tail recovery under `provide { std.sys.MemFs, std.sys.Clock.Fixed }`.
- `TC-PROP-WAL-001` (`std.Tape`): Arbitrary transaction command batches round-trip losslessly through binary WAL framing.
- `TC-TX-001..003`: Explicit `BEGIN`/`COMMIT`/`ROLLBACK`, auto-commit rollback on constraint error, snapshot checkpoint + WAL replay recovery across restart.
- `TC-MODEL-TX-001` (`pkg/verify`): Finite state-machine model check proving ACID atomicity, rollback isolation, and crash recovery (`verify.Proof.Proved`).

## Slice 4 — PackStream, Bolt v5, HTTP Query API v2, Auth & CLI (`src/adapters/protocol_tests.blood`)
- `TC-PS-001`: Golden PackStream v1 binary vectors (`fixtures/data/packstream_vectors.json`) + Bolt handshake negotiation (`60 60 B0 17`).
- `TC-PROP-PS-001` (`std.Tape`): Arbitrary integer, string, list, and map values round-trip identically through PackStream v1 encode/decode.
- `TC-BOLT-001..003`: Chunked framing, `HELLO`/`LOGON`/`RUN`/`PULL`/`BEGIN`/`COMMIT`/`ROLLBACK`/`RESET`/`GOODBYE` session transitions, `IGNORED` while `Failed` until `RESET`.
- `TC-MODEL-BOLT-001` (`pkg/verify`): Exhaustive Bolt v5 connection state-machine model check (`verify.Proof.Proved`).
- `TC-HTTP-001..003`: HTTP Query API v2 (`POST /db/neo4j/query/v2`), transactional `POST /db/neo4j/tx/commit`, error JSON shape.
- `TC-AUTH-001`: Basic Auth header & Bolt `LOGON` verification + HTTP 401 / `Neo.ClientError.Security.Unauthorized` (`42NFF`).

## Slice 5 — Graph Explorer UI & Endpoints (`src/core/explorer_tests.blood`)
- `TC-EXP-001..002`: Pure subgraph deduplication from `Node`/`Relationship`/`Path`/`List`/`Map` results, auto-connecting relationships, live schema summary counts, neighbor expansion.
- `TC-UI-001..004`: HTTP `GET /` / `GET /explorer` static serving, `GET /db/neo4j/explorer/schema`, `POST /db/neo4j/explorer/query`, `POST /db/neo4j/explorer/expand`, `POST /db/neo4j/explorer/sample`.

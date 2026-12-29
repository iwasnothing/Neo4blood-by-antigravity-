# Neo4blood Implementation Checklist (`sdd/tasks.md`)

Ordered strictly in topological slice order. All gates verified passing on `blood 0.0.26 (#9278c48e)`.

## Mode 1 — Spec Extraction & Fixtures
- [x] Pin upstream `neo4j/neo4j` (`release/2026.11` @ `60ecacb5`) in `UPSTREAM_PIN.json`
- [x] Run Graphify Hard Blocking Gate (`graphify extract --code-only` + `graphify cluster-only`) -> 106,236 nodes, 343,810 edges, 1,912 communities
- [x] Copy static upstream assets into `assets/`
- [x] Author modular SDD specifications (`sdd/00-overview-and-scope.md` .. `sdd/06-deferred-and-cutlines.md`)
- [x] Author JSON Schemas (`sdd/schemas/`) and sanitized golden conformance fixtures (`fixtures/{data,wire,db,io,api}/`)
- [x] Complete Spec-vs-Graph validation audit (0 unresolved discrepancies)

## Mode 2 — Test Specs, Scaffold & Red Baseline
- [x] Author `sdd/tests/traceability.md`, `sdd/tests/slice-test-cases.md`, and `sdd/tests/e2e-test-cases.md`
- [x] Scaffold `blood/` project (`package.blood`, `src/core/`, `src/adapters/`, `main.blood`)
- [x] Add `verify` in `test_deps` and verify Red Baseline (`blood check` passes, `blood test` fails strictly on stubs)

## Mode 3 — Slice-by-Slice Implementation & Composition Root Wiring
- [x] **Slice 1 — Core Values, 3-Valued Logic, Schema, Config & GQL Errors** (`REQ-VAL-*`, `REQ-SCH-*`, `REQ-CFG-*`, `REQ-ERR-*`): implemented `core/values.blood`, `core/errors.blood`, `core/config.blood`, `core/schema.blood`; all `TC-VAL-*`, `TC-PROP-VAL-001`, `TC-SCH-*`, `TC-CFG-*`, `TC-ERR-*` green
- [x] **Slice 2 — Pure Property Graph, Indexes, Cypher & Explorer Projection** (`REQ-GRP-*`, `REQ-CYP-*`, `REQ-EXP-*`): implemented `core/graph.blood`, `core/cypher_lexer.blood`, `core/cypher_parser.blood`, `core/cypher_exec.blood`, `core/explorer.blood`; all `TC-GRP-*`, `TC-CYP-*`, `TC-EXP-*` green
- [x] **Slice 3 — Durable Storage, Checksummed WAL & ACID Transactions** (`REQ-WAL-*`, `REQ-TX-*`): implemented `adapters/wal.blood`, `adapters/storage.blood`; `MemFs` torn-tail recovery, `std.Tape` WAL round-trip property test, and `pkg/verify` ACID model check (`verify.Proof.Proved`) green
- [x] **Slice 4 — Bolt v5 PackStream, HTTP Query API v2, Local Auth & CLI** (`REQ-PS-*`, `REQ-BOLT-*`, `REQ-HTTP-*`, `REQ-AUTH-*`, `REQ-CLI-*`): implemented `adapters/auth.blood`, `adapters/packstream.blood`, `adapters/bolt.blood`, `adapters/http_api.blood`, `adapters/server.blood`, `main.blood` via `provide { std.sys.Host }`; PackStream `std.Tape` property test & Bolt `pkg/verify` model check green
- [x] **Slice 5 — Native Blood Desktop Graph Explorer (`pkg/ui`)** (`REQ-UI-*`): built `src/ui/graph_layout.blood`, `src/ui/explorer_app.blood`, `src/ui/explorer_app_tests.blood`, wired `neo4blood ui` / `explorer` in `main.blood` via `provide { std.sys.Host, ui.WindowHost }`, removed HTTP web UI serving

## Final Integration, Wiring & Verification Gate
- [x] Clean `blood check`, `blood lint` (0 warnings/errors), `blood test` (29/29 passed including headless `pkg/ui` GPU canvas & 3-pane Scene tests), and `blood build` (`./neo4blood`, 2.1 MB native binary)
- [x] Differential CLI test (`seed`, `exec`, `shortestPath`, `checkpoint`, `status`)
- [x] Live `neo4blood serve` E2E test: Bolt v5.4 handshake + `HELLO`/`LOGON`/`RUN`/`PULL`/`GOODBYE`, headless HTTP Query API v2, `tx/commit`, and durable WAL recovery in a fresh process
- [x] Headless `pkg/ui` verification (`TC-UI-001..003`: GPU canvas 0 dropped strokes, Elm state transitions, 1280×820 3-pane `ui.Scene` layout)
- [x] Updated `sdd/tasks.md` and `sdd/tests/traceability.md` to verified status

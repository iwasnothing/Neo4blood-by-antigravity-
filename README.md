# Neo4blood

**Neo4blood** is an idiomatic, Spec-Driven Development (SDD) port of **Neo4j Community Edition** (`release/2026.11` @ `60ecacb5`) into the **[Blood](https://blood-lang.org/)** programming language (`v0.0.26`), built using **Graphify** knowledge graphs, compile-time typed effects (`needs` / `provide` / `fails`), refinement types (`where`), shrinking `std.Tape` property tests, `pkg/verify` finite state-machine model checking, and a **native Blood `pkg/ui` GPU desktop Graph Explorer app**.

---

## Highlights & Features

- **Slice 1 — Core Values, 3-Valued Logic, Schema, Config & GQL Errors** (`blood/src/core/`)
  - Full `CypherValue` model (`Null`, `Bool`, `Int`, `Float`, `Str`, `Bytes`, `List`, `Map`, `Node`, `Rel`, `Path`) with Neo4j 3-valued `Equality` (`True` / `False` / `Undefined`), Kleene boolean logic, and `AnyValueComparator` total `ORDER BY` ranking.
  - ElementId v1 formatting (`4:<uuid>:<id>`), `neo4j.conf` parser with bounded `Port` refinement type (`u16 where self >= 1`), `TokenRegistry`, `SchemaCatalog`, and Neo4j + 5-character GQL status codes (`NeoError`).
- **Slice 2 — Pure Property Graph Engine, Indexes & Cypher Evaluator** (`blood/src/core/`)
  - Zero-I/O index-free adjacency `GraphStore` (`out_rels`, `in_rels`), uniqueness & property-existence constraint enforcement, `DELETE` vs `DETACH DELETE`, variable-length traversals (`*min..max`) with Cypher relationship isomorphism, and BFS `shortestPath`.
  - Cypher lexer, recursive-descent parser, and evaluator supporting `CREATE`, `MATCH`, `OPTIONAL MATCH`, `WHERE`, `MERGE` (`ON CREATE SET` / `ON MATCH SET`), `SET`, `REMOVE`, `DELETE`, `DETACH DELETE`, `UNWIND`, `WITH`, `RETURN`, `DISTINCT`, `ORDER BY`, `SKIP`, `LIMIT`, `UNION` / `UNION ALL`, aggregations (`count`, `sum`, `avg`, `min`, `max`, `collect`), `$parameters`, schema DDL (`CREATE/DROP INDEX & CONSTRAINT`), and `EXPLAIN`.
- **Slice 3 — Durable Binary WAL & ACID Transactions** (`blood/src/adapters/wal.blood`, `storage.blood`)
  - Explicit `needs { std.sys.Fs, std.sys.Clock }` storage engine with CRC32-framed binary WAL (`N4BL` magic), torn-tail-safe crash recovery, atomic snapshot checkpointing, and explicit `BEGIN` / `COMMIT` / `ROLLBACK` isolation.
  - Verified with offline `std.sys.MemFs` crash-recovery tests, shrinking `std.Tape` WAL round-trip property tests, and a `pkg/verify` finite state-machine proof (`TC-MODEL-TX-001`).
- **Slice 4 — Bolt v5 PackStream Server, Headless HTTP Query API v2, Local Auth & CLI** (`blood/src/adapters/`, `blood/main.blood`)
  - **Bolt v5.0–5.4 TCP Protocol**: magic handshake (`60 60 B0 17`), chunked framing, PackStream v1 binary codec (including `Node`, `Relationship`, and `Path` structs), and full connection state machine (`HELLO`, `LOGON`, `LOGOFF`, `ROUTE`, `RUN`, `PULL`, `DISCARD`, `BEGIN`, `COMMIT`, `ROLLBACK`, `RESET`, `GOODBYE`) verified with `pkg/verify` (`TC-MODEL-BOLT-001`) and `std.Tape`.
  - **Headless HTTP Query API v2 & Transactional Cypher API**: `POST /db/{db}/query/v2`, `POST /db/{db}/tx/commit`, and `GET /health` (database protocol only — no HTML/web UI served over HTTP).
  - **Single Native Binary**: `ui` / `explorer`, `serve`, `exec`, `seed`, `checkpoint`, `status`, and `shell`, wired via top-level `provide { std.sys.Host, ui.WindowHost }` in `blood/main.blood`.
- **Slice 5 — Native Blood Desktop Graph Explorer (`pkg/ui`)** (`blood/src/ui/`)
  - Pure Blood native GPU desktop application built with `pkg/ui` and `pkg/ui/app` (`ui.app.run`) backed directly by the in-process ACID `DatabaseEngine` (zero HTTP / browser overhead).
  - **3-Pane Neo4j Explorer Layout**:
    - **Top Bar**: Editable Cypher query `v.field`, `Run Cypher` button, preset query chips (`All Graph`, `Actors & Movies`, `Directors`, `Shortest Path`, `Cast Counts`), one-click `Load Movies Sample` loader, live node/rel counters, and dismissible GQL error banner.
    - **Left Schema Sidebar**: Scrollable clickable Node Label chips (color-coded with live counts), Relationship Type chips, Property Keys, Constraints, and Recent Queries history.
    - **Center Stage**: Switchable **Graph** (native GPU `ui.canvas.Ctx` force-directed layout with curved Bezier edges, solid directional arrowheads, anti-aliased circular node discs, selection halos, neighbor spotlighting, zoom/fit/step-physics toolbar, and interactive entity chips), **Table**, and **JSON** views.
    - **Right Property Inspector Drawer**: Inspect selected node/relationship `id`, `elementId`, labels/type, and properties; trigger live in-process `Expand`, `Center`, `Hide`, and per-label color swatches.

> **Pre-Alpha Security Cutline:** Because Blood v0.0.26's native TLS/crypto packages are unaudited, `neo4blood serve` binds plaintext locally (`127.0.0.1`) by default and implements Basic Auth metadata verification while delegating production TLS termination to an external reverse proxy (e.g., Envoy, Caddy, or Nginx). See [sdd/06-deferred-and-cutlines.md](sdd/06-deferred-and-cutlines.md) for details and deferred JVM-only modules.

---

## Repository Layout

```text
.
├── UPSTREAM_PIN.json           # Pinned neo4j/neo4j commit SHA, Blood & Graphify versions
├── graphify-out/
│   └── GRAPH_REPORT.md         # Graphify report (6,422 files, 106,236 nodes, 343,810 edges, 1,912 communities)
├── assets/
│   ├── antlr4/                 # Verbatim upstream Cypher5Lexer.g4 & Cypher5Parser.g4
│   └── logging/                # Verbatim upstream Neo4j JSON logging layouts
├── sdd/
│   ├── 00-overview-and-scope.md
│   ├── 01-values-schema-config.md
│   ├── 02-graph-engine-and-cypher.md
│   ├── 03-storage-wal-transactions.md
│   ├── 04-bolt-http-cli-wiring.md
│   ├── 05-graph-explorer-ui.md
│   ├── 06-deferred-and-cutlines.md
│   ├── schemas/                # Extracted JSON Schema for HTTP Query API v2
│   ├── tests/                  # Requirement traceability matrix & structured test specs
│   └── tasks.md                # Completed topological implementation checklist
├── fixtures/                   # Sanitized offline golden conformance fixtures
└── blood/                      # Idiomatic Blood workspace
    ├── package.blood           # Declares `ui`, `ui.app` (native desktop) and `verify` (test_deps)
    ├── main.blood              # Composition root (`provide { std.sys.Host, ui.WindowHost }`)
    └── src/
        ├── core/               # Pure values, errors, config, schema, graph, Cypher, explorer projection
        ├── adapters/           # WAL, storage, auth, PackStream, Bolt v5, headless HTTP Query API, TCP server
        └── ui/                 # Native Blood pkg/ui desktop Graph Explorer (graph_layout, explorer_app, tests)
```

---

## Quick Start

### Prerequisites
- **[Blood](https://blood-lang.org/) v0.0.26+** and Clang 16+
  ```bash
  curl -fsSL https://blood-lang.org/install.sh | sh
  export PATH="$HOME/.blood/bin:$PATH"
  blood --version
  ```
- **Native Desktop Window Rendering (`pkg/ui`)**:
  - **macOS**: Xcode Command Line Tools 16.3+ (native Metal GPU window out of the box)
  - **Linux**: Vulkan driver + `wgpu-native` v29 + Wayland/XCB/FreeType/HarfBuzz/Fontconfig dev packages (headless tests & CLI/server work without GPU packages)
  - **Windows**: Clang 16+, Win32/D3D12/DirectWrite (experimental in Blood `0.x`)

### Build & Run Tests

```bash
cd blood
blood check
blood lint
blood test
blood build neo4blood.main -o ./neo4blood
```

### Launch Native Desktop Graph Explorer

```bash
./neo4blood ui --data-dir ./data --seed-movies
```

### CLI & Headless Server Examples

```bash
# Seed the Movies graph and run Cypher directly from CLI
./neo4blood seed --data-dir ./data
./neo4blood exec --data-dir ./data --format table \
  "MATCH p = shortestPath((a:Person {name: 'Sandra Bullock'})-[*..6]-(b:Person {name: 'Hugo Weaving'})) RETURN length(p) AS hops"

# Checkpoint WAL into a compact snapshot & inspect status
./neo4blood checkpoint --data-dir ./data
./neo4blood status --data-dir ./data

# Start headless Bolt v5 (:7687) + HTTP Query API v2 (:7474) database server
./neo4blood serve --host 127.0.0.1 --http-port 7474 --bolt-port 7687 --data-dir ./data
```

---

## Verification Summary

| Suite / Gate | Status |
| :--- | :--- |
| `blood check` (types, ownership, refinements, effects) | Pass |
| `blood lint` (static analysis & zero unwired exports) | Pass (0 warnings / 0 errors) |
| `blood test` (unit, golden, `MemFs` torn-WAL recovery, 3 `std.Tape` property tests, 2 `pkg/verify` proofs, 3 headless `pkg/ui` GPU canvas & 3-pane Scene tests) | Pass (29 / 29) |
| `blood build` (`./neo4blood` 2.1 MB native binary with `pkg/ui` embedded) | Pass |
| Live Bolt v5.4 TCP handshake + `HELLO`/`LOGON`/`RUN`/`PULL`/`GOODBYE` | Pass |
| Live headless HTTP Query API v2, `tx/commit` & WAL restart durability | Pass |

---

## License

Upstream Neo4j Community Edition (`https://github.com/neo4j/neo4j`) is licensed under **GPL-3.0-or-later**.

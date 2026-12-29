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
    - **Top Bar**: Editable Cypher query `v.field`, `Run Cypher` button, preset query chips (`All Graph` with no `LIMIT` cap, `Actors & Movies`, `Directors`, adaptive `Shortest Path` that auto-selects connected live nodes such as `Tom Hanks <-> Keanu Reeves`, and `Cast Counts`), non-destructive in-memory `Preview Movies Sample` mode (with `Return to Live DB` and explicit `Write Sample to DB` controls so your persistent DB is never modified unintentionally), live node/rel counters, and dismissible GQL error banner.
    - **Left Schema Sidebar**: Scrollable clickable Node Label chips (color-coded with live counts), Relationship Type chips, Property Keys, Constraints, and Recent Queries history.
    - **Center Stage**: Switchable **Graph** (multi-layer batched native GPU `ui.canvas.Ctx` force-directed layout rendering 171+ nodes / 253+ rels with zero dropped strokes, curved Bezier edges, solid directional arrowheads, anti-aliased circular node discs, selection halos, neighbor spotlighting, **direct canvas click-to-select, 500 ms double-click-to-expand with live top-bar stats sync, drag-to-move/pan, and scroll-to-zoom**, plus a full unfiltered searchable Nodes/Rels grid), **Table** (aligned monospace sheet with compact entity formatting, unified whole-row clamped horizontal panning, and `Cols X–Y / Total` indicator), and **JSON** (pretty-printed multi-line output with line numbers and clamped horizontal pan controls) views.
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
- **[Blood](https://blood-lang.org/) v0.0.26+**
  ```bash
  curl -fsSL https://blood-lang.org/install.sh | sh
  export PATH="$HOME/.blood/bin:$PATH"
  blood --version
  ```
- **C Compiler & Native Desktop Window Rendering (`pkg/ui`)**:
  - **Linux (Windowed Desktop UI)**:
    - **Clang 19+** is required to compile the windowed `pkg/ui` native backend on Linux (`Clang 16+` is only sufficient for headless CLI/server builds without a window). If your default `clang` is older, install `clang-19` (or newer) and point `BLOOD_CC=clang-19` (or symlink `clang`).
    - **`wgpu-native` v29 headers & library**: Place the WebGPU headers (`webgpu.h`, `wgpu.h`) under **`/usr/local/include/webgpu`** (e.g. `/usr/local/include/webgpu/webgpu.h` and `/usr/local/include/webgpu/wgpu.h`) and install `libwgpu_native.so` into `/usr/local/lib` (then run `sudo ldconfig`), so `blood build` detects WebGPU and enables the windowed backend instead of falling back to the headless stub.
    - **System dev libraries**: Vulkan driver + Wayland / XCB / `xkbcommon` / FreeType / HarfBuzz / Fontconfig dev packages (`libwayland-dev`, `libxcb1-dev`, `libxkbcommon-dev`, `libfreetype-dev`, `libharfbuzz-dev`, `libfontconfig-dev`).
    - *(Headless CLI, `neo4blood serve`, and `blood test` work on Linux with Clang 16+ and without WebGPU/display packages.)*
  - **macOS**: Xcode Command Line Tools 16.3+ (native Metal GPU window out of the box)
  - **Windows**: Clang 19+, Win32/D3D12/DirectWrite (experimental in Blood `0.x`)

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
  "MATCH p = shortestPath((a:Person {name: 'Keanu Reeves'})-[*..6]-(b:Person {name: 'Hugo Weaving'})) RETURN length(p) AS hops"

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
| `blood test` (unit, golden, `MemFs` torn-WAL recovery, 3 `std.Tape` property tests, 2 `pkg/verify` proofs, 7 headless `pkg/ui` GPU canvas, 500 ms double-click & clamped pan tests) | Pass (33 / 33) |
| `blood build` (`./neo4blood` 2.2 MB native binary with `pkg/ui` embedded) | Pass |
| Live Bolt v5.4 TCP handshake + `HELLO`/`LOGON`/`RUN`/`PULL`/`GOODBYE` | Pass |
| Live headless HTTP Query API v2, `tx/commit` & WAL restart durability | Pass |

---

## License

Upstream Neo4j Community Edition (`https://github.com/neo4j/neo4j`) is licensed under **GPL-3.0-or-later**.

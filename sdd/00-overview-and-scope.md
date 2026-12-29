# Neo4blood — Architecture Overview, Module Map & Effect Wiring

## Upstream Traceability
- **Repository**: `https://github.com/neo4j/neo4j`
- **Branch / Tag**: `release/2026.11` (`version 2026.11.0`, GPL-3.0-or-later)
- **Pinned Commit**: `60ecacb5367523cd13217e86342047e25c557632` (see `UPSTREAM_PIN.json`)
- **Graphify Knowledge Graph**: `graphify-out/GRAPH_REPORT.md` — 6,422 core files indexed, 106,236 nodes, 343,810 edges, 1,912 Leiden communities (86% EXTRACTED, 14% INFERRED, 0% AMBIGUOUS).
- **Target Blood Compiler**: `blood 0.0.26 (#9278c48e)`

---

## Graphify God Nodes & Leiden Community Map

The top structural hubs discovered by Graphify (`graphify god-nodes --top 25`) align directly with our vertical slices:

| God Node | Degree | Upstream Module | Target Slice & Blood Equivalent |
| :--- | ---: | :--- | :--- |
| `AnyValue` / `Value` / `MapValue` | 1,474 / 949 / 599 | `community/values` | Slice 1: `neo4blood.core.values.CypherValue` |
| `Config` | 933 | `community/configuration` | Slice 1: `neo4blood.core.config.DbConfig` (with `where` refinements) |
| `GqlStatusInfoCodes` / `ErrorGqlStatusObject` | 897 / 663 | `community/neo4j-gql-status` | Slice 1: `neo4blood.core.errors.NeoError` (`fails { NeoError }`) |
| `IndexDescriptor` | 775 | `community/schema` | Slice 1/2: `neo4blood.core.schema.IndexDef` & `ConstraintDef` |
| `LogicalVariable` / `LogicalPlan` / `Cypher5Parser` / `Cypher25Parser` / `QueryState` / `Node` | 2,050 / 1,178 / 759 / 1,019 / 646 / 650 | `community/cypher`, `community/graphdb-api` | Slice 2: `neo4blood.core.graph`, `cypher_lexer`, `cypher_parser`, `cypher_exec` |
| `FileSystemAbstraction` / `PageCursor` / `CursorContext` / `MemoryTracker` | 828 / 903 / 1,593 / 1,893 | `community/io`, `community/wal`, `community/record-storage-engine`, `community/kernel` | Slice 3: `neo4blood.adapters.wal`, `storage`, `tx` (`needs { std.sys.Fs, std.sys.Clock }`) |
| `InternalLog` / `InternalLogProvider` | 567 / 497 | `community/logging` | Cross-cutting: Blood `std.Log` / structured JSON log contracts |

### Key Leiden Communities
- **Communities 2, 3, 4, 5, 7, 8, 9, 11** (`community/cypher`, 38,462 nodes total): Cypher front-end, AST, semantic checks, logical planner, interpreted runtime -> **Slice 2**.
- **Communities 0, 1, 6, 10, 12, 14** (`community/kernel`, `community/record-storage-engine`, `community/kernel-api`, `community/token-api`): Graph store, kernel API, transaction execution, token stores -> **Slices 1, 2, 3**.
- **Community 13** (`community/dbms`, `community/neo4j`, `community/kernel`): Database management lifecycle & composition root -> **Slice 4 (`main.blood`)**.
- **Bolt & HTTP Communities** (`community/bolt` 3,449 nodes, `community/server` 2,474 nodes, `community/cypher-shell` 1,419 nodes): PackStream, Bolt v5 state machine, Query API v2, HTTP static web / explorer serving, CLI -> **Slices 4 & 5**.

---

## Maven Module Inventory & Topological Slice Cutline

| Slice | Layer | Upstream `community/` Modules | Blood Modules | I/O `needs` |
| :--- | :--- | :--- | :--- | :--- |
| **Slice 1** | Leaf Types, Values, Schema, Config & GQL Errors | `values`, `token-api`, `schema`, `configuration`, `neo4j-gql-status`, `neo4j-exceptions`, `neo4j-notifications`, `common` | `core/values.blood`, `core/errors.blood`, `core/config.blood`, `core/schema.blood` | None (pure) |
| **Slice 2** | Pure Property Graph, Indexes, Cypher & Explorer Projection | `graphdb-api`, `kernel-api`, `cypher` (`front-end`, `ir`, `cypher-logical-plans`, `interpreted-runtime`, `expression-evaluator`), `graph-algo` | `core/graph.blood`, `core/cypher_lexer.blood`, `core/cypher_parser.blood`, `core/cypher_exec.blood`, `core/explorer.blood` | None (pure) |
| **Slice 3** | Durable Storage, Checksummed WAL & ACID Transactions | `wal`, `io`, `record-storage-engine`, `storage-engine-util`, `id-generator`, `lock`, `kernel`, `layout` | `adapters/wal.blood`, `adapters/storage.blood`, `adapters/tx.blood` | `std.sys.Fs`, `std.sys.Clock` |
| **Slice 4** | Bolt v5 Server, HTTP Query API v2, Auth & CLI Composition Root | `bolt`, `bolt-messages`, `server`, `server-api`, `security`, `command-line`, `cypher-shell`, `dbms`, `neo4j`, `neo4j-community` | `adapters/packstream.blood`, `adapters/bolt.blood`, `adapters/http_api.blood`, `adapters/auth.blood`, `adapters/cli.blood`, `main.blood` | `std.sys.Host` (`Fs`, `Clock`, `Net`, `Stdio`, `Env`, `Tasks`) |
| **Slice 5** | Neo4blood Graph Explorer Web UI | `server/web` static serving surface + Neo4j Explorer UX parity | `assets/explorer/{index.html,explorer.css,explorer.js}` + `core/explorer.blood` + `adapters/http_api.blood` routes | Served via Slice 4 HTTP |
| **Slice 6** | Explicitly Deferred / Out-of-Scope | `lucene9-shaded`, `lucene-index`, `spatial-index`, `block-storage-engine`, `codegen`, `procedure-compiler`, `genai-plugin`, `push-to-cloud`, `fleet-management`, `fabric`, `udc`, `ssl` (in-process TLS), `import-tool`, `consistency-check`, `native`, `unsafe`, `zstd-proxy`, `arrow-bom` | Documented in `sdd/06-deferred-and-cutlines.md` | N/A |

---

## Java DI / `LifeSupport` / `ServiceLoader` -> Blood `needs` / `provide` Effect Wiring

Neo4j Community does not use Spring; instead it relies on `org.neo4j.collection.Dependencies` (runtime DI container), `org.neo4j.kernel.lifecycle.LifeSupport` (start/stop lifecycle hooks), and `java.util.ServiceLoader` (`META-INF/services/*` for `BoltConnectionProviderFactory`, `SLF4JServiceProvider`, `CapabilityProvider`, Lucene codecs).

In Neo4blood, all runtime service locators and `ServiceLoader` lookups are replaced with compile-time Blood `needs` / `provide` wiring:

```text
[Composition Root: main.blood]
  provide { std.sys.Host }
    ├── CLI (@derive(cli.Command) / args parser) -> exec / shell / serve / status
    ├── Storage & WAL Engine
    │     needs { std.sys.Fs, std.sys.Clock }
    │     (Tests swap: provide { std.sys.MemFs, std.sys.Clock.Fixed }
    │                  or simulated fault-injecting Fs wrapper)
    ├── Pure Graph + Cypher + Explorer Projection Engine
    │     (Zero I/O needs; deterministic, std.Tape + pkg/verify checked)
    ├── Bolt v5 TCP Listener (PackStream framing + state machine)
    │     (Unit/wire tests operate directly on byte frames with zero sockets)
    └── HTTP Server (Query API v2 + Tx/Commit + Graph Explorer API & Static UI)
          (Unit tests exercise pure request->response handler directly)
```

---

## Pre-Alpha Security & TLS Cutline (Skill Principle 6)

- **Unaudited Crypto/TLS**: Blood v0.0.26 marks `std.crypto`, `pkg/tls`, and `pkg/http/tls` as unaudited pre-alpha.
- **Architectural Cutline**: Neo4blood terminates TLS outside the process at an external reverse proxy (e.g. Envoy, Caddy, or Nginx). Inside the process, Bolt (`127.0.0.1:7687` default) and HTTP (`127.0.0.1:7474` default) bind plaintext locally and implement Neo4j's `none` / `basic` auth metadata contracts (`Authorization: Basic ...` and Bolt `LOGON` principal/credentials) without invoking unaudited TLS ciphers.
- **Secret Hygiene**: All fixtures use deterministic placeholders (`neo4j` / `<FAKE_PASSWORD>` / `<FAKE_TOKEN>`).

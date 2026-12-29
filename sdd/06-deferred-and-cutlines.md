# Slice 6 — Explicit Deferred Scope, Non-Goals & Security Cutlines

## Upstream Traceability
- **Commit**: `60ecacb5367523cd13217e86342047e25c557632` (`release/2026.11`)

## Explicitly Deferred Modules & Rationale

| Upstream Module(s) | Category | Rationale & Future Extension Seam |
| :--- | :--- | :--- |
| `community/ssl` | Pre-Alpha TLS Cutline | Blood v0.0.26 native TLS/crypto (`pkg/tls`, `std.crypto`) is unaudited. Terminate TLS externally via Envoy/Caddy/Nginx reverse proxy; Neo4blood binds plaintext locally by default. |
| `community/lucene9-shaded`, `community/lucene-index`, `community/import-vector-util` | JVM-Only Ecosystem | Shaded Apache Lucene 9 JARs and Java SPI codecs (`META-INF/services/org.neo4j.shaded.lucene9.*`). Future Blood port can plug in an inverted/HNSW index adapter behind `core/schema.blood`. |
| `community/spatial-index` | Specialized GIS Index | R-tree / S2 spatial indexing deferred beyond core property/label indexes. |
| `community/block-storage-engine`, `community/block-storage-estimation` | Secondary Storage Engine | Neo4j's alternative block-format engine; Slice 3 targets a clean WAL + snapshot engine with `RecordStorageEngine` parity semantics. |
| `community/codegen`, `community/cypher/slotted-runtime` | JVM Bytecode Generation | Uses ASM (`org.objectweb.asm`) runtime bytecode emission. Blood compiles ahead-of-time to native x86-64/arm64 via LLVM; interpreted/compiled Blood AST evaluator replaces bytecode codegen. |
| `community/procedure-compiler`, `community/procedure`, `community/procedure-api` | Java Annotation Processor / Dynamic JAR Plugins | JVM `javax.annotation.processing.Processor` and dynamic classpath JAR loading. Future extension seam: static Blood procedure registry or Wasm plugin sandbox. |
| `community/genai-plugin`, `community/push-to-cloud`, `community/fleet-management`, `community/fabric`, `community/cloud`, `community/udc` | Cloud / Enterprise-Adjacent / Telemetry | Cloud-specific Aura/AWS/GCP integrations, sharded Fabric routing, and phone-home UDC telemetry are outside Neo4j single-instance Community core. |
| `community/import-tool`, `community/consistency-check`, `community/diagnostics`, `community/monitoring` | Admin Batch Utilities | Deferred after core server, CLI, and Explorer UI; WAL CRC verification already covers baseline consistency checks on recovery. |
| Native `pkg/ui` Vulkan Desktop App | Headless Deployment Cutline | Blood `pkg/ui` requires Vulkan + `wgpu-native` v29 + Wayland/XCB; Slice 5 instead delivers full cross-platform Neo4j Explorer UX served directly over `pkg/http`. |

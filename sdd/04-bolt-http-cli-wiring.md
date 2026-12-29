# Slice 4 — Bolt v5 PackStream Server, HTTP Query API v2, Local Auth & CLI Composition Root

## Scope & Upstream Traceability
- **Commit**: `60ecacb5367523cd13217e86342047e25c557632` (`release/2026.11`)
- **Upstream Modules**:
  - `community/bolt` (`PackstreamBuf.java`, `TypeMarker.java`, Bolt protocol state machine)
  - `community/bolt-messages` (`HelloMessage.java` `0x01`, `GoodbyeMessage.java` `0x02`, `ResetMessage.java` `0x0F`, `RunMessage.java` `0x10`, `BeginMessage.java` `0x11`, `CommitMessage.java` `0x12`, `RollbackMessage.java` `0x13`, `DiscardMessage.java` `0x2F`, `PullMessage.java` `0x3F`, `LogonMessage.java` `0x6A`, `LogoffMessage.java` `0x6B`, `SuccessMessage.java` `0x70`, `RecordMessage.java` `0x71`, `IgnoredMessage.java` `0x7E`, `FailureMessage.java` `0x7F`)
  - `community/server` (`CommunityNeoWebServer.java`, `QueryRequest.java`, `Fieldnames.java`)
  - `community/security` (basic auth credential check)
  - `community/command-line`, `community/cypher-shell`
- **Target Blood Modules**: `blood/src/adapters/packstream.blood`, `blood/src/adapters/bolt.blood`, `blood/src/adapters/http_api.blood`, `blood/src/adapters/auth.blood`, `blood/src/adapters/cli.blood`, `blood/src/main.blood`.

---

## Mandatory Java Blind-Spot Audit (Slice 4)
1. **Bolt Handshake & Chunking**:
   - Client sends 20 bytes: 4-byte magic preamble `60 60 B0 17` followed by 4x 4-byte proposed protocol versions (`[0x00, range, minor, major]`).
   - Server responds with 4-byte negotiated version (supporting Bolt `5.4`, `5.3`, `5.2`, `5.1`, `5.0`, or `00 00 00 00` on mismatch).
   - Every Bolt message is split into chunks: `[u16 BE chunk_len][chunk_bytes...]` terminated by `[0x00, 0x00]`.
2. **PackStream v1 Wire Type Markers (`TypeMarker.java`)**:
   - `TINY_INT` (`-16..127`: single byte `0x00..0x7F`, `0xF0..0xFF`), `INT_8` (`0xC8`), `INT_16` (`0xC9`), `INT_32` (`0xCA`), `INT_64` (`0xCB`), `FLOAT_64` (`0xC1`), `NULL` (`0xC0`), `FALSE` (`0xC2`), `TRUE` (`0xC3`), `BYTES_8/16/32` (`0xCC`/`0xCD`/`0xCE`), `TINY_STRING` (`0x80..0x8F`), `STRING_8/16/32` (`0xD0`/`0xD1`/`0xD2`), `TINY_LIST` (`0x90..0x9F`), `LIST_8/16/32` (`0xD4`/`0xD5`/`0xD6`), `TINY_MAP` (`0xA0..0xAF`), `MAP_8/16/32` (`0xD8`/`0xD9`/`0xDA`), `TINY_STRUCT` (`0xB0..0xBF`), `STRUCT_8/16` (`0xDC`/`0xDD`).
   - Graph entity structs: `Node` (`0x4E` `'N'`, 4 fields: `id`, `labels`, `props`, `element_id`), `Relationship` (`0x52` `'R'`, 8 fields: `id`, `start_id`, `end_id`, `type`, `props`, `element_id`, `start_element_id`, `end_element_id`), `UnboundRelationship` (`0x72` `'r'`, 4 fields), `Path` (`0x50` `'P'`, 3 fields: `nodes`, `rels`, `indices`).
3. **Bolt Connection State Machine**:
   - States: `Connected` -> (`HELLO`) -> `Authentication` (Bolt 5.1+) -> (`LOGON`) -> `Ready` -> (`RUN`) -> `Streaming` -> (`PULL`/`DISCARD`) -> `Ready`; `Ready` -> (`BEGIN`) -> `TxReady` -> (`RUN`) -> `TxStreaming` -> (`PULL`/`DISCARD`) -> `TxReady` -> (`COMMIT`/`ROLLBACK`) -> `Ready`; any error transitions to `Failed` (ignoring subsequent requests with `IGNORED` `0x7E` until `RESET` `0x0F` returns to `Ready`).
   - Verified with `pkg/verify` finite model checking (`TC-MODEL-BOLT-001`).
4. **HTTP Query API v2 (`Fieldnames.java`) & Legacy Transactional Endpoint**:
   - `POST /db/{db}/query/v2`: accepts `{"statement": "...", "parameters": {...}, "includeCounters": true}`; returns `{"data": {"fields": [...], "values": [...]}, "counters": {...}, "bookmarks": [...]}` (or `{"errors": [{"code": "...", "gqlStatus": "...", "message": "..."}]}` with HTTP 400/401/500).
   - `POST /db/{db}/tx/commit`: accepts `{"statements": [{"statement": "...", "parameters": {...}}]}`; returns `{"results": [{"columns": [...], "data": [{"row": [...]}]}], "errors": [...]}`.
   - `GET /health` and `GET /db/{db}/status`: returns server health, version, active database name, and entity counts.
5. **Pre-Alpha TLS Cutline**:
   - Plaintext TCP/HTTP listeners bound to `127.0.0.1` by default. Production TLS MUST terminate at an external reverse proxy.

---

## Behavioral Requirements

- **REQ-PS-001**: PackStream v1 encoder and decoder MUST round-trip all `CypherValue` types (Null, Bool, Int across all width boundaries, Float, String, Bytes, List, Map, Node, Relationship, Path) identically to `PackstreamBuf.java`.
- **REQ-BOLT-001**: Bolt handshake MUST validate `60 60 B0 17` magic bytes and negotiate the highest mutually supported Bolt 5.x version (5.4 down to 5.0), replying `00 00 00 00` if none match.
- **REQ-BOLT-002**: Bolt framing MUST reassemble multi-chunk messages delimited by `0x0000` and frame outbound response structs into valid chunks (`<= 65535` bytes per chunk).
- **REQ-BOLT-003**: Bolt state machine MUST handle `HELLO`, `LOGON`, `LOGOFF`, `RUN`, `PULL`, `DISCARD`, `BEGIN`, `COMMIT`, `ROLLBACK`, `RESET`, and `GOODBYE`, returning `SUCCESS`, `RECORD`, `IGNORED`, or `FAILURE` with Neo4j/GQL error metadata.
- **REQ-HTTP-001**: `POST /db/{db}/query/v2` MUST parse `QueryRequest` JSON, execute Cypher through the ACID transaction engine, and serialize `QueryResponse` matching `Fieldnames.java` (`data.fields`, `data.values`, optional `counters`, `bookmarks`, or `errors`).
- **REQ-HTTP-002**: `POST /db/{db}/tx/commit` MUST execute a batch of Cypher statements atomically inside a single ACID transaction, rolling back all statements if any fails.
- **REQ-AUTH-001**: When `auth_enabled = true`, both Bolt `LOGON` (`scheme: "basic"`) and HTTP `Authorization: Basic ...` MUST verify configured credentials and reject invalid/missing credentials with `Neo.ClientError.Security.Unauthorized` (HTTP 401 / Bolt `FAILURE`).
- **REQ-CLI-001**: The compiled `neo4blood` binary MUST support subcommands: `serve [--host H] [--http-port P] [--bolt-port B] [--data-dir D] [--config FILE] [--seed-movies]`, `exec [--data-dir D] [--format json|table] <CYPHER>`, `shell [--data-dir D]`, and `status [--data-dir D]`, returning exit code `0` on success and non-zero with structured error output on failure.

---

## Acceptance Criteria & Fixture Mapping
- `REQ-PS-001` -> `fixtures/data/packstream_vectors.json`, `TC-PROP-PS-001` (`std.Tape`)
- `REQ-BOLT-001..003` -> `fixtures/wire/bolt_v5_session.json`, `TC-MODEL-BOLT-001` (`pkg/verify`)
- `REQ-HTTP-001..002` -> `fixtures/wire/http_query_api_v2.json`
- `REQ-AUTH-001` -> `fixtures/wire/auth_basic.json`
- `REQ-CLI-001` -> `fixtures/api/cli_invocations.json`

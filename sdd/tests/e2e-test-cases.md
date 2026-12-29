# Cross-Slice End-to-End Test Specifications (`sdd/tests/e2e-test-cases.md`)

- **TC-E2E-001 (Full Composition Root Persistence & Restart)**:
  1. Start `neo4blood exec` / `Database.open` against an isolated temp data dir.
  2. Execute `CREATE CONSTRAINT ...`, `CREATE` Movies graph, `MATCH` + aggregation, and verify output parity.
  3. Re-open database from disk (forcing WAL + snapshot recovery) and confirm all nodes, relationships, properties, and constraints survive identically.
- **TC-E2E-002 (Live `neo4blood serve` Bolt v5 + HTTP Query API v2 + Graph Explorer UI)**:
  1. Launch compiled `neo4blood serve --host 127.0.0.1 --http-port <H> --bolt-port <B> --data-dir <TMP> --seed-movies`.
  2. Connect raw TCP Bolt v5 client: send handshake `60 60 B0 17` + v5.4, verify negotiated version `00 00 04 05`, send `HELLO` -> `LOGON` -> `RUN "MATCH (m:Movie) RETURN m.title ORDER BY m.title"` -> `PULL` -> `GOODBYE`, assert exact PackStream `SUCCESS` + `RECORD` frames.
  3. Send HTTP `POST /db/neo4j/query/v2` creating a new node, restart server, query again via HTTP to verify durable WAL persistence across restarts.
  4. Open `http://127.0.0.1:<H>/` in live browser: verify Neo4blood Explorer renders Movies graph canvas, run Cypher query, click node to open property inspector, double-click node to expand neighbors, toggle Graph/Table/JSON views, assert zero console/network errors.

# Slice 5 — Neo4blood Graph Explorer Web UI

## Scope & Upstream Traceability
- **Upstream Alignment**: `community/server/src/main/java/org/neo4j/server/web` (Neo4j Community HTTP web serving surface) + Neo4j Explorer / Neo4j Browser UX model.
- **Target Blood Modules**:
  - `blood/src/core/explorer.blood` (pure graph subgraph extraction, schema summary aggregation, neighborhood expansion)
  - `blood/src/adapters/http_api.blood` (Explorer REST endpoints + static UI serving on `GET /` and `GET /explorer`)
  - `assets/explorer/index.html`, `assets/explorer/explorer.css`, `assets/explorer/explorer.js` (zero-external-CDN, self-contained Neo4j Explorer-style web application served directly by `neo4blood serve`).

---

## Behavioral Requirements

- **REQ-UI-001 (Explorer Static Hosting)**: `neo4blood serve` MUST serve the Neo4blood Graph Explorer HTML application on `GET /` and `GET /explorer` (HTTP 200, `text/html; charset=utf-8`), along with its CSS/JS assets (`/explorer/explorer.css`, `/explorer/explorer.js`) with zero external CDN dependencies so it works completely offline.
- **REQ-UI-002 (Live Schema Endpoint)**: `GET /db/{db}/explorer/schema` MUST return deterministic JSON containing `database`, `nodeCount`, `relationshipCount`, `labels` (`[{name, count}]`), `relationshipTypes` (`[{name, count}]`), `propertyKeys`, `indexes`, and `constraints`.
- **REQ-UI-003 (Explorer Query & Graph Projection Endpoint)**: `POST /db/{db}/explorer/query` MUST accept `{"statement": "...", "parameters": {...}}`, execute the Cypher statement via the ACID engine, and return:
  - `fields`: column names
  - `rows`: tabular JSON rows
  - `graph`: deduplicated `{ nodes: [{id, elementId, labels, properties}], relationships: [{id, elementId, type, startNodeId, endNodeId, startNodeElementId, endNodeElementId, properties}] }` extracted recursively from returned `Node`, `Relationship`, `Path`, `List`, and `Map` values (also auto-including connecting relationships between returned nodes when present in the graph!)
  - `counters`: Neo4j mutation counters
  - `executionMs`: query runtime in milliseconds
- **REQ-UI-004 (Neighbor Expansion Endpoint)**: `POST /db/{db}/explorer/expand` MUST accept `{"nodeId": <int>, "limit": <int>}` and return the incident relationships and neighbor nodes of `nodeId` so double-clicking a node in the Explorer canvas expands its neighborhood live.
- **REQ-UI-005 (Sample Dataset Loader Endpoint)**: `POST /db/{db}/explorer/sample` MUST load a rich, idempotent Neo4j Movies & Actors sample graph (Person/Movie nodes, ACTED_IN/DIRECTED/PRODUCED/FOLLOWS relationships) inside an ACID WAL-persisted transaction so users can explore a graph with one click.
- **REQ-UI-006 (Interactive Explorer UI Capabilities)**: The served web UI MUST provide:
  1. **Schema Sidebar**: Live node/relationship totals, clickable label badges and relationship-type pills (clicking executes a bounded preview `MATCH` query), property keys, and constraints/indexes.
  2. **Cypher Query Bar**: Multi-line editor (`Ctrl/Cmd+Enter` to run), Run button, query history, preset query chips, "Load Movies Sample" button, execution timing & mutation stats pill, and inline GQL error banner.
  3. **Force-Directed Graph Canvas**: Interactive HTML5 Canvas/SVG graph renderer with physics simulation (repulsion, spring edges, centering), pan & zoom, node dragging (pin on drag), label color palette, curved edges for parallel/bidirectional relationships with edge type labels, hover neighborhood highlighting, fit-to-screen, zoom controls, physics play/pause, and SVG/JSON export.
  4. **Property Inspector Drawer**: Clicking a node or relationship displays its `elementId`, labels/type, full properties table, label caption/color selector, and quick actions ("Expand Neighbors", "Focus", "Hide").
  5. **View Switcher**: Seamless toggle between **Graph**, **Table**, and **JSON** views for every query response.

---

## Acceptance Criteria & Fixture Mapping
- `REQ-UI-001..005` -> `fixtures/wire/explorer_projection.json`, `blood/tests/slice05_explorer_test.blood`
- `REQ-UI-006` -> Live browser verification against running `neo4blood serve` (zero console errors, sample load, Cypher query, graph canvas render, node inspection, neighbor expansion, Graph/Table/JSON toggle).

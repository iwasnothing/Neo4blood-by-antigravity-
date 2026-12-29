# Slice 5 — Neo4blood Native Desktop Graph Explorer (`pkg/ui`)

## Scope & Architecture
- **Target Surface**: Native GPU desktop application written 100% in Blood using `pkg/ui` and `pkg/ui/app` (`ui.app.run`), backed directly by the in-process ACID `DatabaseEngine` — **no HTTP server or web frontend is used for the UI**.
- **Target Blood Modules**:
  - `blood/src/core/explorer.blood` (pure graph subgraph extraction, neighbor expansion, schema summary, Movies sample Cypher dataset)
  - `blood/src/ui/graph_layout.blood` (pure Blood force-directed 2D physics layout, viewport camera, label color palette, and zero-drop GPU vector painter via `ui.canvas.Ctx`: grid lines, curved `quad_bezier` parallel relationships, `tri_solid` directional arrowheads, anti-aliased `ring` filled node discs, selection halo & neighborhood spotlighting)
  - `blood/src/ui/explorer_app.blood` (Elm-style `ExplorerState`, `ExplorerMsg`, `explorer_draw`, `explorer_on`, and `run_desktop_explorer` via `ui.app.run`)
  - `blood/main.blood` (`neo4blood ui [--data-dir D] [--seed-movies]` / `neo4blood explorer` wired via `provide { std.sys.Host, ui.WindowHost }`)

---

## Behavioral Requirements

- **REQ-UI-001 (Native Desktop Launch)**: `neo4blood ui` (and alias `neo4blood explorer`) MUST launch a native GPU desktop window (`ui.app.run`, 1280×820 dark theme) backed directly by the in-process `DatabaseEngine` with zero HTTP server dependency.
- **REQ-UI-002 (Live Schema Sidebar)**: The left sidebar MUST display live clickable Node Label chips (color-coded with entity counts), Relationship Type chips, Property Keys, Constraints, and Recent Queries history; clicking any label or relationship chip executes an unbounded `MATCH` query directly in-process.
- **REQ-UI-003 (Interactive Cypher Query Bar, Adaptive Presets & Non-Destructive Preview)**: The top bar MUST provide an editable `v.field` Cypher query input, `Run Cypher` button, preset query chips (`All Graph` without `LIMIT 100`, `Actors & Movies`, `Directors`, adaptive `Shortest Path` that selects connected nodes present in the live database, `Cast Counts`), non-destructive in-memory `Preview Movies Sample` (never mutating the persistent `DatabaseEngine` on disk, with `Return to Live DB` and explicit `Write Sample to DB` controls), and a dismissible GQL error banner on syntax/constraint failures.
- **REQ-UI-004 (Batched Native GPU Graph Canvas & Direct Interaction)**: The center stage MUST render arbitrarily large graphs (171+ nodes / 253+ rels) across batched `ui.canvas.Ctx` layers with zero dropped strokes/triangles, curved Bezier separation for parallel edges, solid directional arrowheads, anti-aliased circular node discs, selection halo & neighbor spotlighting, direct pointer interaction (`v.on_input`: click-to-select node/edge, double-click-to-expand node, drag node / pan background, wheel zoom), zoom/fit/step-physics toolbar controls, and a full unfiltered searchable entity grid (no 16/12 entity cap).
- **REQ-UI-005 (Multi-View Switcher with Horizontal Panning & Property Inspector Drawer)**: Users MUST be able to switch between **Graph**, **Table** (aligned multi-column grid with compact entity cells and horizontal pan controls), and **JSON** (pretty-printed multi-line output with line numbers and horizontal pan controls) views; selecting any node or relationship MUST populate the right Property Inspector drawer with `id`, `elementId`, labels/type, full properties, per-label color swatches, and live actions (`Expand`, `Center`, `Hide`).

---

## Acceptance Criteria & Verification
- `TC-UI-001` (`blood/src/ui/explorer_app_tests.blood`): Verifies `paint_graph_canvas` paints the 15-node / 20-rel Movies preview graph with `ctx.len() >= 60`, `ctx.tri_len() == 20`, `ctx.dropped() == 0`, and zero mutation to the live `DatabaseEngine`.
- `TC-UI-002` (`blood/src/ui/explorer_app_tests.blood`): Verifies full Elm `explorer_on` transitions (preview load, Cypher execution, node selection, in-process neighbor expansion, label color styling, Graph/Table/JSON view switching, and GQL error banner/dismissal) against `std.sys.MemFs`.
- `TC-UI-003` (`blood/src/ui/explorer_app_tests.blood`): Verifies full 1280×820 3-pane desktop layout & draw pass across Graph, Table, and JSON views via headless `ui.Window.headless(.Dark)` + `ui.Scene.open` + `ui.OutlineText`.
- `TC-UI-004` (`blood/src/ui/explorer_app_tests.blood`): Verifies adaptive `Shortest Path` preset works on a Movies DB without Sandra Bullock (`Tom Hanks <-> Keanu Reeves`) as well as arbitrary custom-label graphs.
- `TC-UI-005` (`blood/src/ui/explorer_app_tests.blood`): Verifies `ALL_GRAPH_QUERY` returns all 180 nodes / 260 relationships with no `LIMIT` and batched GPU layers (`paint_grid_layer`, `paint_edges_batch`, `paint_nodes_batch`) paint every primitive with `dropped() == 0`.
- `TC-UI-006` (`blood/src/ui/explorer_app_tests.blood`): Verifies direct canvas pointer click selection, drag movement, double-click neighbor expansion, wheel zoom, and entity picker filter/tab state.
- `TC-UI-007` (`blood/src/ui/explorer_app_tests.blood`): Verifies pretty-printed multi-line JSON, horizontal pan offset controls (`PanHorizRight`/`Left`/`Reset`), and non-destructive `PreviewMoviesSample` / `ExitPreviewMode` isolation from a populated live DB.

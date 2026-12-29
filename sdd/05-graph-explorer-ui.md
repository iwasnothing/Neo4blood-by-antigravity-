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
- **REQ-UI-002 (Live Schema Sidebar)**: The left sidebar MUST display live clickable Node Label chips (color-coded with entity counts), Relationship Type chips, Property Keys, Constraints, and Recent Queries history; clicking any label or relationship chip executes a bounded `MATCH` query directly in-process.
- **REQ-UI-003 (Interactive Cypher Query Bar & GQL Diagnostics)**: The top bar MUST provide an editable `v.field` Cypher query input, `Run Cypher` button, preset query chips (`All Graph`, `Actors & Movies`, `Directors`, `Shortest Path`, `Cast Counts`), one-click `Load Movies Sample` loader, and a dismissible GQL error banner on syntax/constraint failures.
- **REQ-UI-004 (Native GPU Force-Directed Graph Canvas)**: The center stage MUST render nodes and directed relationships via `ui.canvas.Ctx` with curved Bezier separation for parallel edges, solid directional arrowheads, anti-aliased circular node discs, selection halo & neighbor spotlighting, zoom/fit/step-physics toolbar controls, and clickable entity chips.
- **REQ-UI-005 (Multi-View Switcher & Property Inspector Drawer)**: Users MUST be able to switch between **Graph**, **Table**, and **JSON** result views; selecting any node or relationship MUST populate the right Property Inspector drawer with `id`, `elementId`, labels/type, full properties, per-label color swatches, and live actions (`Expand`, `Center`, `Hide`).

---

## Acceptance Criteria & Verification
- `TC-UI-001` (`blood/src/ui/explorer_app_tests.blood`): Verifies `paint_graph_canvas` paints the 15-node / 20-rel Movies graph with `ctx.len() >= 60`, `ctx.tri_len() == 20`, and `ctx.dropped() == 0`.
- `TC-UI-002` (`blood/src/ui/explorer_app_tests.blood`): Verifies full Elm `explorer_on` transitions (sample load, Cypher execution, node selection, in-process neighbor expansion, label color styling, Graph/Table/JSON view switching, and GQL error banner/dismissal) against `std.sys.MemFs`.
- `TC-UI-003` (`blood/src/ui/explorer_app_tests.blood`): Verifies full 1280×820 3-pane desktop layout & draw pass via headless `ui.Window.headless(.Dark)` + `ui.Scene.open` + `ui.OutlineText`.

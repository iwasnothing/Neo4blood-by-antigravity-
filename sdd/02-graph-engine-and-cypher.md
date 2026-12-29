# Slice 2 — Pure Property Graph Engine, Indexes, Cypher & Explorer Projection

## Scope & Upstream Traceability
- **Commit**: `60ecacb5367523cd13217e86342047e25c557632` (`release/2026.11`)
- **Upstream Modules**:
  - `community/graphdb-api` (`Node.java`, `Relationship.java`, `Path.java`, `Direction.java`)
  - `community/kernel-api` (`Read.java`, `Write.java`, `SchemaRead.java`, `SchemaWrite.java`)
  - `community/cypher` (`front-end/parser/v5`, `cypher-logical-plans`, `interpreted-runtime`, `expression-evaluator`)
  - `community/graph-algo` (`ShortestPath.java`)
- **Graphify Hubs**: `LogicalVariable` (2,050), `LogicalPlan` (1,178), `Cypher5Parser` (759), `QueryState` (646), `Node` (650), `SemanticCheck` (542).
- **Target Blood Modules**: `blood/src/core/graph.blood`, `blood/src/core/cypher_lexer.blood`, `blood/src/core/cypher_parser.blood`, `blood/src/core/cypher_exec.blood`, `blood/src/core/explorer.blood`.
- **Effect Constraint**: **Zero I/O `needs`** — entire slice is pure, deterministic, Wasm-ready, and directly testable with `std.Tape` property tests and `pkg/verify`.

---

## Mandatory Java Blind-Spot Audit (Slice 2)
1. **Cypher Relationship Uniqueness per `MATCH` Clause**:
   - Within a single `MATCH` pattern, Cypher MUST NOT traverse the same relationship twice in a single path match (relationship isomorphism), whereas nodes MAY be revisited unless filtered.
2. **`DELETE` vs `DETACH DELETE`**:
   - `DELETE n` on a node that still has incident relationships MUST fail with `Neo.ClientError.Schema.ConstraintValidationFailed` (GQL `22N77`). `DETACH DELETE n` removes all incident relationships first, then removes `n`.
3. **Null Property Removal**:
   - `SET n.prop = null` or `REMOVE n.prop` removes `prop` from `n`'s property map; `n.missing` evaluates to `Null`.
4. **Aggregation Implicit Grouping**:
   - In `RETURN a.name, count(b)`, non-aggregating expressions (`a.name`) form the grouping key; `count(*)` counts all rows (including nulls), while `count(expr)` ignores `Null` values (`sum`, `avg`, `min`, `max`, `collect` likewise skip `Null`).
5. **Case-Insensitive Keywords, Case-Sensitive Identifiers/Labels/Properties**:
   - Cypher keywords (`MATCH`, `match`, `Return`, `CREATE`, `WHERE`, `AND`, `OR`, `NOT`, `IS NULL`, `CONTAINS`, `STARTS WITH`, `ENDS WITH`) are case-insensitive; identifiers, labels, relationship types, and property keys are case-sensitive. Backtick-quoted identifiers (`` `my label` ``) are supported.
6. **Index-Free Adjacency**:
   - Each live node directly stores outgoing and incoming relationship ID lists so 1-hop and multi-hop traversals run in O(degree) without global relationship table scans.

---

## Behavioral Requirements

- **REQ-GRP-001**: `GraphStore` MUST maintain nodes and directed typed relationships with index-free adjacency (`out_rels`, `in_rels`), label-to-node inverted indexes, and relationship-type indexes.
- **REQ-GRP-002**: Deleting a node with remaining incident relationships via `delete_node` MUST fail with `ConstraintValidationFailed`; `detach_delete_node` MUST atomically remove all incident relationships and the node.
- **REQ-GRP-003**: Node uniqueness constraints (`CREATE CONSTRAINT ... FOR (n:Label) REQUIRE n.prop IS UNIQUE`) MUST be enforced on `CREATE`, `MERGE`, and `SET`, rejecting duplicates with `Neo.ClientError.Schema.ConstraintValidationFailed`.
- **REQ-GRP-004**: Graph traversal MUST support directed (`OUTGOING`, `INCOMING`, `BOTH`), variable-length (`*min..max`, `*`, `*n`), and BFS `shortestPath` traversals enforcing Cypher relationship uniqueness.
- **REQ-CYP-001**: The Cypher lexer and parser MUST parse parameterized and literal statements supporting: `CREATE`, `MATCH`, `OPTIONAL MATCH`, `WHERE`, `WITH`, `RETURN` (`DISTINCT`, `AS`, `ORDER BY [ASC|DESC]`, `SKIP`, `LIMIT`), `SET`, `REMOVE`, `DELETE`, `DETACH DELETE`, `MERGE` (with `ON CREATE SET` / `ON MATCH SET`), `UNWIND`, `UNION` / `UNION ALL`, `CREATE/DROP INDEX`, `CREATE/DROP CONSTRAINT`, and `EXPLAIN`.
- **REQ-CYP-002**: Expression evaluation MUST support arithmetic (`+`, `-`, `*`, `/`, `%`), string concatenation (`+`), list indexing/slicing, map/property access (`n.k`), comparisons (`=`, `<>`, `<`, `<=`, `>`, `>=`), `IN`, `STARTS WITH`, `ENDS WITH`, `CONTAINS`, `IS NULL`, `IS NOT NULL`, 3-valued logic (`AND`, `OR`, `XOR`, `NOT`), `CASE WHEN ... THEN ... ELSE ... END`, and core built-in functions (`id`, `elementId`, `labels`, `type`, `keys`, `properties`, `count`, `sum`, `avg`, `min`, `max`, `collect`, `size`, `length`, `nodes`, `relationships`, `startNode`, `endNode`, `toLower`, `toUpper`, `trim`, `coalesce`, `toString`, `toInteger`, `toFloat`, `abs`, `head`, `tail`, `last`, `range`, `shortestPath`).
- **REQ-CYP-003**: Query execution MUST return deterministic `QueryResult { fields, rows, counters, plan_summary }`, where `counters` tracks `nodes_created`, `nodes_deleted`, `relationships_created`, `relationships_deleted`, `properties_set`, `labels_added`, `labels_removed`, `indexes_added`, `constraints_added`.
- **REQ-CYP-004**: Query parameters (`$param`) MUST bind cleanly from request parameter maps without string interpolation or injection risk.
- **REQ-EXP-001**: Pure explorer projection (`core/explorer.blood`) MUST extract a deduplicated `{ nodes, relationships }` graph subgraph from any `QueryResult` (recursively traversing `Node`, `Relationship`, `Path`, `List`, and `Map` values) and compute live schema summaries (node count, rel count, per-label counts, per-rel-type counts, property keys, indexes, constraints).

---

## Acceptance Criteria & Fixture Mapping
- `REQ-GRP-001..004` -> `fixtures/db/graph_crud_and_traversal.json`, `fixtures/db/schema_constraints.json`
- `REQ-CYP-001..004` -> `fixtures/db/cypher_movies_suite.json`, `fixtures/db/cypher_aggregations_and_merge.json`
- `REQ-EXP-001` -> `fixtures/wire/explorer_projection.json`

# Slice 1 — Core Values, 3-Valued Logic, Schema, Config & GQL Errors

## Scope & Upstream Traceability
- **Commit**: `60ecacb5367523cd13217e86342047e25c557632` (`release/2026.11`)
- **Upstream Modules**:
  - `community/values` (`AnyValue.java`, `Equality.java`, `TernaryComparator.java`, `AnyValueComparator.java`, `DefaultElementIdMapperV1.java`)
  - `community/token-api` (`TokenConstants.java`, `NamedToken.java`)
  - `community/schema` (`IndexDescriptor.java`, `ConstraintDescriptor.java`)
  - `community/configuration` (`Config.java`, `GraphDatabaseSettings.java`)
  - `community/neo4j-gql-status` (`GqlStatusInfoCodes.java`, `ErrorGqlStatusObject.java`)
  - `community/neo4j-exceptions` (`Neo4jException.java`, `CypherExecutionException.java`, `SyntaxException.java`)
- **Graphify Hubs**: `AnyValue` (1,474 edges), `Value` (949), `MapValue` (599), `Config` (933), `GqlStatusInfoCodes` (897), `IndexDescriptor` (775), `ErrorGqlStatusObject` (663).
- **Target Blood Modules**: `blood/src/core/values.blood`, `blood/src/core/errors.blood`, `blood/src/core/config.blood`, `blood/src/core/schema.blood`.

---

## Mandatory Java Blind-Spot Audit (Slice 1)
1. **3-Valued Cypher Equality (`org.neo4j.values.Equality`)**:
   - Unlike Java `Object.equals`, Cypher equality returns `Equality.{True, False, Undefined}`.
   - `null = null` evaluates to `Undefined` (NOT `True`!), `null = 1` evaluates to `Undefined`, `NaN = NaN` evaluates to `False`.
   - Cross-type numeric equality: `Int(42) = Float(42.0)` evaluates to `True`; `Int(42) = String("42")` evaluates to `False`.
   - List equality `[1, null] = [1, 2]` evaluates to `False` (definite mismatch at index 1), whereas `[1, null] = [1, null]` evaluates to `Undefined`.
2. **Cypher `ORDER BY` Total Ordering (`AnyValueComparator`)**:
   - Deterministic cross-type sort rank (ascending): `Map` < `Node` < `Relationship` < `List` < `Path` < `String` < `Boolean` (`false < true`) < `Number` (`Int`/`Float`, with `NaN` last among numbers) < `Null` (nulls sort LAST in ascending order, FIRST in descending order).
3. **Element ID Format (`DefaultElementIdMapperV1.java`)**:
   - Format: `4:<database-uuid>:<entity-id>` (e.g., `4:00000000-0000-0000-0000-000000000000:42`).
4. **Refinement Types & Config Bounds**:
   - Network ports (`1..=65535`), WAL buffer sizes (`>= 4096`), query timeouts, and max depth bounds map directly to Blood refinement predicates (`where`) or checked constructors.
5. **UTF-16 vs UTF-8 Strings**:
   - Neo4j JVM `String.length()` counts UTF-16 code units; Cypher `size(str)` counts Unicode code points (`str.chars().count()` in Blood). Strings are stored as valid UTF-8 `str`.
6. **Map Key Order & Null Property Semantics**:
   - In Neo4j, setting a node/relationship property to `null` REMOVES that property key from the entity; properties never store `null`.

---

## Behavioral Requirements

- **REQ-VAL-001**: The system MUST represent all core Cypher value variants: `Null`, `Bool(bool)`, `Int(i64)`, `Float(f64)`, `Str(str)`, `Bytes(Vec<u8>)`, `List(Vec<CypherValue>)`, `Map(Vec<(str, CypherValue)>)`, `Node(NodeValue)`, `Relationship(RelValue)`, and `Path(PathValue)`.
- **REQ-VAL-002**: Cypher equality (`cypher_eq`) MUST implement Neo4j 3-valued `Equality.{True, False, Undefined}` semantics, including `Null` propagation, `NaN != NaN`, cross-type `Int`/`Float` equality, and element-wise `List`/`Map` equality with `Undefined` propagation.
- **REQ-VAL-003**: Cypher ordering (`cypher_cmp`) MUST implement Neo4j's deterministic total order for `ORDER BY` (Maps < Nodes < Relationships < Lists < Paths < Strings < Booleans < Numbers < Null), placing `NaN` after finite numbers and `Null` last in ascending order.
- **REQ-VAL-004**: 3-valued boolean logic (`and3`, `or3`, `not3`, `xor3`) MUST obey SQL/Cypher Kleene logic (`False AND Undefined = False`, `True OR Undefined = True`, `NOT Undefined = Undefined`).
- **REQ-VAL-005**: Element IDs MUST be formatted deterministically as `4:<db_uuid>:<id>` matching `DefaultElementIdMapperV1`.
- **REQ-VAL-006**: `CypherValue` MUST serialize cleanly to/from Neo4j Query API plain JSON (with deterministic key ordering and exact numeric/null/entity representation).
- **REQ-SCH-001**: Schema metadata MUST support named `IndexDef` (label + property key) and `ConstraintDef` (`NodePropertyUniqueness`, `NodePropertyExistence`, `RelPropertyExistence`) with idempotent creation (`IF NOT EXISTS`) and deterministic duplicate-name error reporting.
- **REQ-SCH-002**: Token registries MUST assign stable monotonically increasing non-negative token IDs for labels, relationship types, and property keys with O(1) lookup by name or ID.
- **REQ-CFG-001**: `DbConfig` MUST parse Neo4j-compatible key=value `neo4j.conf` syntax (ignoring `#` comments and blank lines), enforce bounded port refinement (`Port = u16 where self >= 1`), and provide safe defaults (`bolt_port = 7687`, `http_port = 7474`, `bind_host = "127.0.0.1"`, `data_dir = "./data"`, `auth_enabled = false`, `default_db = "neo4j"`).
- **REQ-ERR-001**: Every database error MUST carry a Neo4j legacy code (e.g., `Neo.ClientError.Statement.SyntaxError`, `Neo.ClientError.Schema.ConstraintValidationFailed`, `Neo.ClientError.Security.Unauthorized`, `Neo.DatabaseError.General.UnknownError`), a standard 5-character GQL status code (e.g., `42I06`, `22N77`, `42NFF`, `50N42`), and a human-readable message.

---

## Acceptance Criteria & Fixture Mapping
- `REQ-VAL-001..006` -> `fixtures/data/values_equality_matrix.json`, `fixtures/data/values_ordering.json`
- `REQ-SCH-001..002` -> `fixtures/db/schema_constraints.json`
- `REQ-CFG-001` -> `fixtures/io/neo4j_conf_cases.json`
- `REQ-ERR-001` -> `fixtures/data/gql_errors.json`

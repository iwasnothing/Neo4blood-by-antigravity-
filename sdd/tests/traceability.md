# Requirement-to-Test Traceability Matrix (`sdd/tests/traceability.md`)

| Req ID | Test ID(s) | Test Kind | Fixture / Upstream Origin | Blood Test Location | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-VAL-001..006` | `TC-VAL-002..006`, `TC-PROP-VAL-001` | Golden + `std.Tape` | `fixtures/data/values_equality_matrix.json`, `DefaultElementIdMapperV1.java` | `blood/src/core/values_tests.blood` | Verified |
| `REQ-SCH-001..002` | `TC-SCH-001` | Unit | `community/schema`, `token-api` | `blood/src/core/values_tests.blood` | Verified |
| `REQ-CFG-001` | `TC-CFG-001` | Unit + Refinement | `community/configuration` | `blood/src/core/values_tests.blood` | Verified |
| `REQ-ERR-001` | `TC-ERR-001` | Unit | `GqlStatusInfoCodes.java` | `blood/src/core/values_tests.blood` | Verified |
| `REQ-GRP-001..004` | `TC-GRP-001`, `TC-CYP-003`, `TC-CYP-005` | Unit | `community/graphdb-api`, `graph-algo` | `blood/src/core/cypher_tests.blood` | Verified |
| `REQ-CYP-001..004` | `TC-CYP-001..005` | Golden + Unit | `fixtures/db/cypher_movies_suite.json` | `blood/src/core/cypher_tests.blood` | Verified |
| `REQ-EXP-001` | `TC-EXP-001` | Unit | `sdd/05-graph-explorer-ui.md` | `blood/src/core/cypher_tests.blood` | Verified |
| `REQ-WAL-001..003` | `TC-WAL-001..002`, `TC-PROP-WAL-001` | `MemFs` + Fault + `std.Tape` | `fixtures/wire/http_query_api_v2.json` | `blood/src/adapters/storage_tests.blood` | Verified |
| `REQ-TX-001..004` | `TC-TX-001`, `TC-MODEL-TX-001` | `MemFs` + `pkg/verify` | `community/kernel`, `lock` | `blood/src/adapters/storage_tests.blood` | Verified |
| `REQ-PS-001` | `TC-PS-001`, `TC-PROP-PS-001` | Golden + `std.Tape` | `fixtures/data/packstream_vectors.json` | `blood/src/adapters/protocol_tests.blood` | Verified |
| `REQ-BOLT-001..003` | `TC-BOLT-001`, `TC-MODEL-BOLT-001` | Wire + `pkg/verify` + Live TCP | `community/bolt`, `bolt-messages` | `blood/src/adapters/protocol_tests.blood` + Live TCP | Verified |
| `REQ-HTTP-001..002` | `TC-HTTP-001` | Wire + Live HTTP | `fixtures/wire/http_query_api_v2.json` | `blood/src/adapters/protocol_tests.blood` + Live HTTP | Verified |
| `REQ-AUTH-001` | `TC-HTTP-001` | Unit | `fixtures/wire/http_query_api_v2.json` | `blood/src/adapters/protocol_tests.blood` | Verified |
| `REQ-CLI-001` | `TC-E2E-001` | E2E Binary | `./neo4blood seed/exec/checkpoint/status/serve` | Live CLI + WAL Recovery | Verified |
| `REQ-UI-001..005` | `TC-UI-001..007` | Native GPU Canvas + Elm + Interactive Input + Headless `ui.Scene` | `blood/src/ui/*` (`pkg/ui` + `pkg/ui/app`) | `blood/src/ui/explorer_app_tests.blood` | Verified |

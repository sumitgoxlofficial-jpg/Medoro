// Writes the PharmaFlow OpenAPI document (served live at /api/v1/openapi) to docs/pharmaflow/openapi.json.
//   pnpm exec tsx scripts/pharmaflow-openapi.mts
import { writeFileSync } from "node:fs";
import { openApiSpec } from "../src/domain/pharmaflow/openapi";
writeFileSync(new URL("../docs/pharmaflow/openapi.json", import.meta.url), JSON.stringify(openApiSpec, null, 2) + "\n");
console.log("docs/pharmaflow/openapi.json written");

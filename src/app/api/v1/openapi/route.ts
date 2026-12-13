import { openApiSpec } from "@/domain/pharmaflow/openapi";

export const dynamic = "force-dynamic";

/** OpenAPI 3.1 document for the versioned PharmaFlow API. */
export function GET() {
  return Response.json(openApiSpec, { headers: { "Cache-Control": "public, max-age=300" } });
}

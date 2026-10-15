// Generates src/generated/api.d.ts from the backend's Swagger JSON.
// Usage: CUMAVI_API_DOCS_URL=http://localhost:3000/docs-json pnpm --filter @cumavi-pos/api-client generate:types
import { writeFile, mkdir } from 'node:fs/promises';

import openapiTS, { astToString } from 'openapi-typescript';

const source = process.env.CUMAVI_API_DOCS_URL;
if (!source) {
  console.error('Set CUMAVI_API_DOCS_URL to the backend Swagger JSON (e.g. http://localhost:3000/docs-json).');
  process.exit(1);
}

const ast = await openapiTS(new URL(source));
const output = new URL('../src/generated/api.d.ts', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, `// Generated from ${source}. Do not edit by hand.\n${astToString(ast)}`);
console.log(`Wrote ${output.pathname}`);

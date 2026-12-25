/**
 * Made By Ai
 * Quick sanity check for the generated OpenAPI document.
 * Run while the app is up:  node scripts/check-swagger.mjs
 * Reports missing summaries / response schemas and a per-tag operation count.
 */
const url = process.env.SWAGGER_URL ?? 'http://localhost:3000/api/docs-json';

const res = await fetch(url);
if (!res.ok) {
  console.error(`Failed to fetch ${url}: ${res.status}`);
  process.exit(1);
}
const doc = await res.json();
const problems = [];
const byTag = {};
let operations = 0;

for (const [path, methods] of Object.entries(doc.paths ?? {})) {
  for (const [method, op] of Object.entries(methods)) {
    if (!['get', 'post', 'patch', 'put', 'delete'].includes(method)) continue;
    operations++;
    const label = `${method.toUpperCase()} ${path}`;
    const tag = op.tags?.[0] ?? '(untagged)';
    byTag[tag] = (byTag[tag] ?? 0) + 1;
    if (!op.summary) problems.push(`${label}: missing summary`);
    if (!op.responses || Object.keys(op.responses).length === 0) {
      problems.push(`${label}: missing responses`);
    } else {
      const hasSuccess = Object.keys(op.responses).some((s) => s.startsWith('2'));
      if (!hasSuccess) problems.push(`${label}: missing 2xx response`);
    }
    const hasBodyParam = (op.parameters ?? []).some(
      (p) => p.in === 'body' || p.in === 'formData',
    );
    if (hasBodyParam && !op.requestBody) problems.push(`${label}: body param but no requestBody`);
  }
}

console.log(`SwimNow OpenAPI ${doc.info?.version}: ${operations} operations across ${Object.keys(doc.paths).length} paths`);
console.log('By tag:', byTag);
console.log(`Security schemes: ${Object.keys(doc.components?.securitySchemes ?? {}).join(', ')}`);
if (problems.length) {
  console.error('\nProblems:\n' + problems.map((p) => ' - ' + p).join('\n'));
  process.exit(1);
}
console.log('OK: every operation has a summary and documented responses.');

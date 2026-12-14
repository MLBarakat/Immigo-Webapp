#!/usr/bin/env node
// Fails when: a scenario marked automated/passing has no spec file or no test titled with its ID;
// a spec test ID is not in ui-acceptance.json; a scenario of the requested phase or lower is still "planned".
// Usage: node tests/ui-agent/scripts/check-ui-traceability.mjs [--phase N]
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const acc = JSON.parse(fs.readFileSync(path.join(root, 'ui-acceptance.json'), 'utf8'));
const phaseArg = process.argv.indexOf('--phase');
const phase = phaseArg > -1 ? Number(process.argv[phaseArg + 1]) : null;
const specs = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, f.name);
  if (f.isDirectory()) walk(p); else if (f.name.endsWith('.spec.ts')) specs.push(p);
}})(path.join(root, 'specs'));
const found = new Map();
for (const s of specs) for (const m of fs.readFileSync(s, 'utf8').matchAll(/\b([A-Z0-9]{3,5}-\d{2})\b/g)) {
  if (!found.has(m[1])) found.set(m[1], new Set()); found.get(m[1]).add(path.relative(root, s));
}
const ids = new Set(acc.scenarios.map((s) => s.id)); const errors = [];
for (const s of acc.scenarios) {
  const has = found.has(s.id);
  if (['automated', 'passing'].includes(s.status) && !has) errors.push(`${s.id} is ${s.status} but no spec mentions it`);
  if (phase !== null && s.phase <= phase && s.status === 'planned') errors.push(`${s.id} (phase ${s.phase}) still planned`);
}
for (const [id, files] of found) if (/^(AUTH|ONB|HDR|LFT|RGT|CTR|CRD|INT|PRC|MOD|MOB|A11Y|I18N|THM|VIS|RES|PERF|SAFE)-/.test(id) && !ids.has(id)) errors.push(`${id} used in ${[...files].join(',')} but not in ui-acceptance.json`);
console.log(`scenarios=${acc.scenarios.length} specsFound=${specs.length} idsReferenced=${found.size}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('UI traceability OK');

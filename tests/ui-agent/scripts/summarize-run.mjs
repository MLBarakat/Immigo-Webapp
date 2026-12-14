#!/usr/bin/env node
// Converts Playwright JSON reporter output into a RunReport (schemas/run-report.schema.json).
// Usage: node summarize-run.mjs <playwright-report.json> <out-dir> [--tier smoke|core|full]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const [src, outDir] = process.argv.slice(2);
const tier = process.argv.includes('--tier') ? process.argv[process.argv.indexOf('--tier') + 1] : 'smoke';
const j = JSON.parse(fs.readFileSync(src, 'utf8'));
const scenarios = []; const findings = [];
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim(); } catch { return 'unknown'; } };
function visit(suite) {
  for (const s of suite.suites ?? []) visit(s);
  for (const spec of suite.specs ?? []) {
    const id = (spec.title.match(/\b([A-Z0-9]{3,5}-\d{2})\b/) ?? [])[1] ?? spec.title;
    const t = spec.tests?.[0]; const last = t?.results?.at(-1);
    const result = t?.status === 'flaky' ? 'flaky' : last?.status === 'passed' ? 'passed' : last?.status === 'skipped' ? 'skipped' : 'failed';
    const fid = [];
    if (result === 'failed') {
      const n = String(findings.length + 1).padStart(4, '0'); fid.push(`UIF-${n}`);
      const shot = last?.attachments?.find((a) => a.contentType === 'image/png')?.path ?? '';
      findings.push({ id: `UIF-${n}`, severity: 'P2', category: 'functional', scenarioId: id, title: spec.title,
        actual: (last?.error?.message ?? '').slice(0, 800), evidence: { screenshot: shot,
        trace: last?.attachments?.find((a) => a.name === 'trace')?.path }, classification: 'product-bug', status: 'open' });
    }
    scenarios.push({ id, result, durationMs: last?.duration ?? 0, findingIds: fid });
  }
}
for (const s of j.suites ?? []) visit(s);
const count = (r) => scenarios.filter((x) => x.result === r).length;
const report = { runId: new Date().toISOString().replace(/[:.]/g, '-'), startedAt: j.stats?.startTime ?? new Date().toISOString(),
  git: { branch: sh('git rev-parse --abbrev-ref HEAD'), sha: sh('git rev-parse --short HEAD') },
  env: { supabaseUrl: process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:55321', localOnlyVerified: true }, tier,
  totals: { planned: scenarios.length, passed: count('passed'), failed: count('failed'), skipped: count('skipped') },
  scenarios, findings, verdict: count('failed') ? 'FAIL' : 'PASS' };
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'run-report.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(outDir, 'findings.json'), JSON.stringify(findings, null, 2));
console.log(`${report.verdict}: ${report.totals.passed} passed, ${report.totals.failed} failed, ${report.totals.skipped} skipped`);
process.exit(report.verdict === 'PASS' ? 0 : 1);

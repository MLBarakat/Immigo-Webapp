import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

/**
 * Generate the UI traceability index (plan §6.6, Phase 2).
 *
 * Reads:
 * - docs/ui-spec/**\/*.md front matter (id, title, status, scenarios, snapshots)
 * - tests/ui-agent/ui-acceptance.json (optional uiSpec and component fields)
 * - docs/ui-spec/04-component-catalogue.md (component names/files)
 *
 * Writes docs/ui-spec/06-traceability-index.md: spec -> scenarios -> snapshots,
 * flags specs with no scenarios, and keeps behaviour and visual scenarios apart.
 *
 * Usage:
 *   node scripts/generate-ui-traceability-index.mjs          write the index
 *   node scripts/generate-ui-traceability-index.mjs --check  fail when stale or invalid
 */

const root = process.cwd();
const uiSpecRoot = resolve(root, 'docs/ui-spec');
const outputPath = resolve(uiSpecRoot, '06-traceability-index.md');
const acceptancePath = resolve(root, 'tests/ui-agent/ui-acceptance.json');
const cataloguePath = resolve(uiSpecRoot, '04-component-catalogue.md');

function rel(path) {
  return relative(root, path).split(sep).join('/');
}

function walk(directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute, out);
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(absolute);
  }
  return out;
}

function parseList(value, blockLines) {
  const inline = value.trim();
  if (inline.startsWith('[') && inline.endsWith(']')) {
    return inline.slice(1, -1).split(',').map((item) => item.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  }
  if (inline.length > 0) return [inline.replace(/^['"]|['"]$/g, '')];
  return blockLines
    .map((line) => line.replace(/^\s*-\s*/, '').trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
}

function parseFrontMatter(content) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!match) return null;
  const lines = match[1].split(/\r?\n/);
  const meta = {};
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!pair) continue;
    const [, key, value] = pair;
    if (value.trim() === '') {
      const block = [];
      let next = index + 1;
      while (next < lines.length && /^\s+-\s+/.test(lines[next])) {
        block.push(lines[next]);
        next += 1;
      }
      meta[key] = block;
      index = next - 1;
    } else {
      meta[key] = value;
    }
  }
  return meta;
}

const acceptance = JSON.parse(readFileSync(acceptancePath, 'utf8'));
const catalogueText = existsSync(cataloguePath) ? readFileSync(cataloguePath, 'utf8') : '';
const errors = [];

function readList(meta, key) {
  const value = meta[key];
  if (Array.isArray(value)) {
    return value
      .map((line) => line.replace(/^\s*-\s+/, '').trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }
  return parseList(value ?? '', []);
}

const specFiles = walk(uiSpecRoot).filter((file) => file !== outputPath).sort();
const specs = [];
const specIds = new Set();
for (const file of specFiles) {
  const meta = parseFrontMatter(readFileSync(file, 'utf8'));
  if (!meta || !meta.id) continue;
  if (specIds.has(meta.id)) errors.push(`duplicate spec id: ${meta.id} (${rel(file)})`);
  specIds.add(meta.id);
  specs.push({
    id: meta.id,
    title: (meta.title ?? '').replace(/^['"]|['"]$/g, ''),
    status: (meta.status ?? '').replace(/^['"]|['"]$/g, ''),
    file: rel(file),
    scenarios: readList(meta, 'scenarios'),
    snapshots: readList(meta, 'snapshots'),
  });
}

const scenarioIds = new Set(acceptance.scenarios.map((scenario) => scenario.id));
for (const spec of specs) {
  for (const id of spec.scenarios) {
    if (!scenarioIds.has(id)) errors.push(`${spec.id} lists scenario ${id}, which is not in ui-acceptance.json`);
  }
}

const scenarioRows = [];
for (const scenario of acceptance.scenarios) {
  if (scenario.uiSpec !== undefined) {
    if (typeof scenario.uiSpec !== 'string' || !specIds.has(scenario.uiSpec)) {
      errors.push(`${scenario.id}.uiSpec must be a spec id under docs/ui-spec (got ${JSON.stringify(scenario.uiSpec)})`);
    }
  }
  if (scenario.component !== undefined) {
    if (typeof scenario.component !== 'string' || scenario.component.length === 0) {
      errors.push(`${scenario.id}.component must be a non-empty string`);
    } else if (!catalogueText.includes(scenario.component)) {
      errors.push(`${scenario.id}.component "${scenario.component}" is not in docs/ui-spec/04-component-catalogue.md`);
    }
  }
  const isVisual = typeof scenario.spec === 'string' && scenario.spec.replace(/\\/g, '/').startsWith('specs/visual/');
  scenarioRows.push({ ...scenario, isVisual });
}

const flagged = specs.filter((spec) => spec.scenarios.length === 0);
const linkedBySpec = new Map(specs.map((spec) => [spec.id, scenarioRows.filter((scenario) => scenario.uiSpec === spec.id)]));
const unlinkedScenarios = scenarioRows.filter((scenario) => !scenario.uiSpec);
const visualScenarios = scenarioRows.filter((scenario) => scenario.isVisual);
const behaviourScenarios = scenarioRows.filter((scenario) => !scenario.isVisual);

const lines = [
  '---',
  'id: UI-TRACE-01',
  'title: Traceability index',
  'status: Draft',
  'owner: Product owner',
  'reviewed: 2026-12-25',
  'features: []',
  'adrs: []',
  'sources:',
  '  - docs/ui-spec/**/*.md',
  '  - tests/ui-agent/ui-acceptance.json',
  '  - docs/ui-spec/04-component-catalogue.md',
  '  - scripts/generate-ui-traceability-index.mjs',
  'scenarios: []',
  'snapshots: []',
  'supersedes: []',
  'open_questions: []',
  '---',
  '',
  '# Traceability index',
  '',
  'Generated from UI spec front matter and `tests/ui-agent/ui-acceptance.json` by `scripts/generate-ui-traceability-index.mjs`. Do not edit this file by hand; run `npm run ui:traceability`.',
  '',
  '## Specs',
  '',
  '| Spec | Title | Status | Scenarios (front matter) | Linked scenarios (`uiSpec`) | Snapshots | Flags |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...specs.map((spec) => {
    const linked = linkedBySpec.get(spec.id).length;
    const flags = [];
    if (spec.scenarios.length === 0) flags.push('no scenarios');
    if (spec.snapshots.length === 0) flags.push('no snapshots');
    const title = spec.title.split('|').join('\\|');
    const scenarioText = spec.scenarios.length > 0 ? spec.scenarios.join(', ') : '—';
    const snapshotText = spec.snapshots.length > 0 ? spec.snapshots.join(', ') : '—';
    return `| ${spec.id} | ${title} | ${spec.status} | ${scenarioText} | ${linked} | ${snapshotText} | ${flags.length > 0 ? flags.join('; ') : '—'} |`;
  }),
  '',
  `Specs with no scenarios: ${flagged.length > 0 ? flagged.map((spec) => spec.id).join(', ') : 'none'}.`,
  '',
  '## Scenarios',
  '',
  `Total scenarios: ${scenarioRows.length}. Linked by \`uiSpec\`: ${scenarioRows.length - unlinkedScenarios.length}. Unlinked: ${unlinkedScenarios.length}. ` +
    `Optional \`component\` set: ${scenarioRows.filter((scenario) => scenario.component !== undefined).length}.`,
  '',
  '### Behaviour and visual assertions (kept separate, GAP-15)',
  '',
  `- Behaviour scenarios: ${behaviourScenarios.length} (specs outside \`specs/visual/\`).`,
  `- Visual scenarios: ${visualScenarios.length} (\`specs/visual/\`): ${visualScenarios.map((scenario) => scenario.id).join(', ') || 'none'}.`,
  '',
  '### Scenarios without a `uiSpec` link',
  '',
  unlinkedScenarios.length > 0
    ? unlinkedScenarios.map((scenario) => `- ${scenario.id} — ${scenario.title}`).join('\n')
    : 'None.',
  '',
].join('\n');

const check = process.argv.includes('--check');
const current = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : '';

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

if (check) {
  if (current !== lines) {
    console.error('Traceability index is stale. Run: npm run ui:traceability');
    process.exit(1);
  }
  console.log(`Traceability index is up to date (${specs.length} specs, ${scenarioRows.length} scenarios).`);
} else if (current !== lines) {
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, lines, 'utf8');
  console.log(`wrote ${rel(outputPath)} (${specs.length} specs, ${scenarioRows.length} scenarios)`);
} else {
  console.log('Traceability index is already up to date.');
}

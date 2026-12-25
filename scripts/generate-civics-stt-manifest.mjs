#!/usr/bin/env node
/**
 * Build the STT eval manifest from the generated civics audio catalog.
 *
 * Usage:
 *   node scripts/generate-civics-stt-manifest.mjs [catalogDir] [outputFile] [--smoke]
 *
 * audioPath values are relative to catalogDir, so run the STT eval with
 * catalogDir as the audioBaseDir:
 *   npx tsx eval/stt/runner.ts eval/stt/civics.manifest.jsonl tests/fixtures/audio/civics-answers
 *
 * --smoke writes a 10-case stratified subset (q-001 and q-002 of 2020-128 for
 * every accent) to eval/stt/civics.smoke.manifest.jsonl by default, for a fast
 * local check before the full 1,140-clip batch run.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const smoke = args.includes('--smoke');
const positional = args.filter((arg) => !arg.startsWith('--'));
const audioRoot = process.env.CIVICS_AUDIO_DIR?.trim()
  ? path.resolve(root, process.env.CIVICS_AUDIO_DIR)
  : path.resolve(root, 'tests', 'fixtures', 'audio');
// positional[0] is a direct catalogDir (like the STT runner's second argument).
// CIVICS_AUDIO_DIR is the parent that contains civics-answers/ and civics-questions/.
const catalogDir = positional[0]
  ? path.resolve(root, positional[0])
  : path.join(audioRoot, 'civics-answers');
const outputFile = path.resolve(
  root,
  positional[1] || (smoke ? 'eval/stt/civics.smoke.manifest.jsonl' : 'eval/stt/civics.manifest.jsonl'),
);
const catalogPath = path.join(catalogDir, 'catalog.json');

if (!fs.existsSync(catalogPath)) {
  console.error(`Civics catalog not found: ${catalogPath}`);
  process.exit(1);
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
if (!Array.isArray(catalog)) {
  console.error(`Civics catalog must be an array: ${catalogPath}`);
  process.exit(1);
}

const selected = smoke
  ? catalog.filter((entry) => (
      entry
      && typeof entry === 'object'
      && entry.edition === '2020-128'
      && (entry.id === 'q-001' || entry.id === 'q-002')
    ))
  : catalog;
if (smoke && selected.length !== 10) {
  console.error(`Expected 10 smoke cases (q-001 and q-002 x 5 accents), found ${selected.length}.`);
  process.exit(1);
}

const rows = selected.map((entry) => {
  if (
    typeof entry !== 'object'
    || entry === null
    || typeof entry.id !== 'string'
    || typeof entry.accent !== 'string'
    || typeof entry.spoken_answer !== 'string'
    || typeof entry.wav_path !== 'string'
  ) {
    console.error(`Malformed catalog entry: ${JSON.stringify(entry)}`);
    process.exit(1);
  }
  const audioPath = entry.wav_path.replaceAll('\\', '/');
  if (!fs.existsSync(path.join(catalogDir, audioPath))) {
    console.error(`Missing clip for ${entry.id} (${entry.accent}): ${audioPath}`);
    process.exit(1);
  }
  return {
    audioPath,
    accent: entry.accent,
    reference: entry.spoken_answer,
    itemId: entry.id,
  };
});

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
console.log(`Wrote ${rows.length} cases to ${path.relative(root, outputFile)}`);

import fs from 'node:fs';
import path from 'node:path';

export const CIVICS_EDITIONS = ['2008-100', '2020-128'] as const;
export type CivicsEdition = (typeof CIVICS_EDITIONS)[number];

export const CIVICS_ACCENTS = ['arabic', 'french', 'indian', 'spanish', 'us_english'] as const;
export type CivicsAccent = (typeof CIVICS_ACCENTS)[number];

/** Which generated-civics corpus the loader points at. Both are local-only and gitignored. */
export type CivicsCorpus = 'answers' | 'questions';

const CORPUS_DIR: Record<CivicsCorpus, string> = {
  answers: 'civics-answers',
  questions: 'civics-questions',
};

export interface CivicsClipEntry {
  edition: CivicsEdition;
  accent: CivicsAccent;
  voice: string;
  number: number;
  id: string;
  question: string;
  /** The spoken text for the clip. answers corpus: `spoken_answer`; questions corpus: `spoken_question`. */
  spoken_answer: string;
  /** Normalized relative path (forward slashes), relative to the catalog directory. */
  wav_path: string;
}

export interface CivicsClip extends CivicsClipEntry {
  /** Absolute path to the WAV file on disk. */
  absolutePath: string;
}

export interface CivicsClipFilter {
  edition?: CivicsEdition;
  accent?: CivicsAccent;
  itemId?: string;
}

const CATALOG_CACHE = new Map<string, readonly CivicsClipEntry[]>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRelativeWavPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.?\//, '');
}

function parseCatalogEntry(value: unknown): CivicsClipEntry {
  if (!isRecord(value)) throw new Error('Invalid civics catalog entry: expected an object.');
  const { edition, accent, voice, number, id, question, spoken_answer, spoken_question, wav_path } = value;
  const spoken = typeof spoken_answer === 'string' ? spoken_answer : typeof spoken_question === 'string' ? spoken_question : undefined;
  if (
    typeof edition !== 'string'
    || !(CIVICS_EDITIONS as readonly string[]).includes(edition)
    || typeof accent !== 'string'
    || !(CIVICS_ACCENTS as readonly string[]).includes(accent)
    || typeof voice !== 'string'
    || typeof number !== 'number'
    || !Number.isInteger(number)
    || typeof id !== 'string'
    || typeof question !== 'string'
    || typeof spoken !== 'string'
    || typeof wav_path !== 'string'
  ) {
    throw new Error(`Invalid civics catalog entry: ${JSON.stringify(value)}`);
  }
  return {
    edition: edition as CivicsEdition,
    accent: accent as CivicsAccent,
    voice,
    number,
    id,
    question,
    spoken_answer: spoken,
    wav_path: normalizeRelativeWavPath(wav_path),
  };
}

/**
 * Directory containing the local-only corpus folders (`civics-answers/`,
 * `civics-questions/`). Defaults to `tests/fixtures/audio`; set
 * `CIVICS_AUDIO_DIR` to the parent of another copy to relocate both corpora.
 */
export function getCivicsAudioRoot(): string {
  const override = process.env.CIVICS_AUDIO_DIR?.trim();
  return override
    ? path.resolve(process.cwd(), override)
    : path.resolve(process.cwd(), 'tests', 'fixtures', 'audio');
}

/** Catalog directory for one generated civics corpus. */
export function getCivicsCatalogDir(corpus: CivicsCorpus = 'answers'): string {
  return path.join(getCivicsAudioRoot(), CORPUS_DIR[corpus]);
}

/**
 * True when the local-only generated civics corpus is present (catalog.json
 * exists). Tests that need the clips use this to skip cleanly on checkouts
 * without the corpus while still exercising every clip locally or when
 * CIVICS_AUDIO_DIR points at a copy.
 */
export function hasCivicsCorpus(corpus: CivicsCorpus = 'answers'): boolean {
  return fs.existsSync(path.join(getCivicsCatalogDir(corpus), 'catalog.json'));
}

export function loadCivicsCatalog(corpus: CivicsCorpus = 'answers'): readonly CivicsClipEntry[] {
  const catalogDir = getCivicsCatalogDir(corpus);
  const cached = CATALOG_CACHE.get(catalogDir);
  if (cached) return cached;

  const catalogPath = path.join(catalogDir, 'catalog.json');
  if (!fs.existsSync(catalogPath)) {
    throw new Error(
      `Civics audio catalog not found at ${catalogPath}. ` +
        'Copy the generated civics-answers/ and civics-questions/ folders there, ' +
        'or set CIVICS_AUDIO_DIR to the directory that contains them.',
    );
  }
  const parsed: unknown = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error(`Civics audio catalog is malformed (${catalogPath}): expected an array.`);
  }
  const entries = Object.freeze(parsed.map(parseCatalogEntry));
  CATALOG_CACHE.set(catalogDir, entries);
  return entries;
}

function resolveClip(entry: CivicsClipEntry, corpus: CivicsCorpus = 'answers'): CivicsClip {
  const catalogDir = getCivicsCatalogDir(corpus);
  const absolutePath = path.resolve(catalogDir, entry.wav_path);
  const rootWithSeparator = catalogDir.endsWith(path.sep) ? catalogDir : `${catalogDir}${path.sep}`;
  if (!absolutePath.startsWith(rootWithSeparator)) {
    throw new Error(`Civics clip path escapes the catalog directory: ${entry.wav_path}`);
  }
  if (!fs.existsSync(absolutePath)) {
    throw new Error(
      `Civics audio clip missing: ${absolutePath} (${entry.edition} ${entry.id} ${entry.accent}).`,
    );
  }
  return { ...entry, absolutePath };
}

export function listCivicsClips(
  filter: CivicsClipFilter = {},
  corpus: CivicsCorpus = 'answers',
): CivicsClip[] {
  return loadCivicsCatalog(corpus)
    .filter((entry) => (
      (!filter.edition || entry.edition === filter.edition)
      && (!filter.accent || entry.accent === filter.accent)
      && (!filter.itemId || entry.id === filter.itemId)
    ))
    .map((entry) => resolveClip(entry, corpus));
}

export function getCivicsClip(
  edition: CivicsEdition,
  itemId: string,
  accent: CivicsAccent,
  corpus: CivicsCorpus = 'answers',
): CivicsClip {
  const entry = loadCivicsCatalog(corpus).find((candidate) => (
    candidate.edition === edition
    && candidate.id === itemId
    && candidate.accent === accent
  ));
  if (!entry) {
    throw new Error(`No civics clip for corpus ${corpus} edition ${edition} item ${itemId} accent ${accent}.`);
  }
  return resolveClip(entry, corpus);
}

/**
 * Read a catalog clip as base64 so a mocked `/transcript` response can return
 * it as `audioData` (the app decodes base64 strings into its Polly track).
 */
export function getCivicsClipBase64(
  edition: CivicsEdition,
  itemId: string,
  accent: CivicsAccent,
  corpus: CivicsCorpus = 'answers',
): string {
  const clip = getCivicsClip(edition, itemId, accent, corpus);
  return fs.readFileSync(clip.absolutePath).toString('base64');
}

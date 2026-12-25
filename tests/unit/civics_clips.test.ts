import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CIVICS_ACCENTS,
  CIVICS_EDITIONS,
  getCivicsAudioRoot,
  getCivicsClip,
  getCivicsClipBase64,
  getCivicsCatalogDir,
  hasCivicsCorpus,
  listCivicsClips,
  loadCivicsCatalog,
} from '../fixtures/audio/civicsClips';
import { answerInBank } from '../../amplify/functions/transcript/turn/matching';

const ROOT = process.cwd();
const BANK_FILES = {
  '2008-100': 'amplify/functions/transcript/civics-bank.2008-100.json',
  '2020-128': 'amplify/functions/transcript/civics-bank.2020-128.json',
} as const;

function readBank(edition: keyof typeof BANK_FILES): {
  items: Array<{ id: string; number: number; question: string; acceptableAnswers?: string[] }>;
} {
  return JSON.parse(fs.readFileSync(path.join(ROOT, BANK_FILES[edition]), 'utf8')) as {
    items: Array<{ id: string; number: number; question: string; acceptableAnswers?: string[] }>;
  };
}

const originalCivicsAudioDir = process.env.CIVICS_AUDIO_DIR;

afterEach(() => {
  if (originalCivicsAudioDir === undefined) {
    delete process.env.CIVICS_AUDIO_DIR;
  } else {
    process.env.CIVICS_AUDIO_DIR = originalCivicsAudioDir;
  }
});

describe('civics audio root resolution', () => {
  it('defaults to tests/fixtures/audio and resolves both corpora under CIVICS_AUDIO_DIR', () => {
    delete process.env.CIVICS_AUDIO_DIR;
    expect(getCivicsAudioRoot()).toBe(path.resolve(process.cwd(), 'tests', 'fixtures', 'audio'));
    expect(getCivicsCatalogDir()).toBe(
      path.resolve(process.cwd(), 'tests', 'fixtures', 'audio', 'civics-answers'),
    );
    expect(getCivicsCatalogDir('questions')).toBe(
      path.resolve(process.cwd(), 'tests', 'fixtures', 'audio', 'civics-questions'),
    );

    const overrideRoot = path.join(os.tmpdir(), 'immigo-civics-audio-override');
    process.env.CIVICS_AUDIO_DIR = overrideRoot;
    expect(getCivicsAudioRoot()).toBe(path.resolve(overrideRoot));
    expect(getCivicsCatalogDir('answers')).toBe(
      path.join(path.resolve(overrideRoot), 'civics-answers'),
    );
    expect(getCivicsCatalogDir('questions')).toBe(
      path.join(path.resolve(overrideRoot), 'civics-questions'),
    );
  });

  it('parses a questions catalog with spoken_question into the shared spoken text field', () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'immigo-civics-questions-'));
    try {
      const corpusDir = path.join(tempRoot, 'civics-questions');
      const clipDir = path.join(corpusDir, '2020-128', 'us_english');
      fs.mkdirSync(clipDir, { recursive: true });
      const wavPath = path.join(clipDir, '127_q-127.wav');
      const wavBytes = Buffer.from('RIFF0000WAVEfmt ');
      fs.writeFileSync(wavPath, wavBytes);
      fs.writeFileSync(
        path.join(corpusDir, 'catalog.json'),
        JSON.stringify([{
          edition: '2020-128',
          accent: 'us_english',
          voice: 'en-US-AriaNeural',
          number: 127,
          id: 'q-127',
          question: 'What is Memorial Day?',
          spoken_question: 'What is Memorial Day?',
          wav_path: '2020-128/us_english/127_q-127.wav',
        }]),
      );
      process.env.CIVICS_AUDIO_DIR = tempRoot;

      expect(hasCivicsCorpus('questions')).toBe(true);
      expect(hasCivicsCorpus('answers')).toBe(false);
      const [entry] = loadCivicsCatalog('questions');
      expect(entry).toMatchObject({ id: 'q-127', spoken_answer: 'What is Memorial Day?' });
      const clip = getCivicsClip('2020-128', 'q-127', 'us_english', 'questions');
      expect(clip.absolutePath).toBe(path.resolve(wavPath));
      expect(
        Buffer.from(
          getCivicsClipBase64('2020-128', 'q-127', 'us_english', 'questions'),
          'base64',
        ).equals(wavBytes),
      ).toBe(true);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});

const hasCorpus = hasCivicsCorpus();

// ALLOW_SKIP: local-only 418 MB generated civics answer corpus at tests/fixtures/audio/civics-answers; restore it or set CIVICS_AUDIO_DIR to run these catalog/WAV/matcher checks.
describe.skipIf(!hasCorpus)('shared civics audio clips fixture', () => {
  it('has all 1,140 generated clips: both editions x five accents', () => {
    const catalog = loadCivicsCatalog();
    expect(catalog).toHaveLength(1140);
    expect(listCivicsClips()).toHaveLength(1140);

    const byEdition = new Map<string, number>();
    const byAccent = new Map<string, number>();
    for (const entry of catalog) {
      byEdition.set(entry.edition, (byEdition.get(entry.edition) ?? 0) + 1);
      byAccent.set(entry.accent, (byAccent.get(entry.accent) ?? 0) + 1);
    }
    expect(Object.fromEntries(byEdition)).toEqual({
      '2008-100': 500,
      '2020-128': 640,
    });
    expect(Object.fromEntries(byAccent)).toEqual({
      arabic: 228,
      french: 228,
      indian: 228,
      spanish: 228,
      us_english: 228,
    });

    for (const edition of CIVICS_EDITIONS) {
      const bank = readBank(edition);
      expect(bank.items).toHaveLength(edition === '2008-100' ? 100 : 128);
      for (const accent of CIVICS_ACCENTS) {
        const clips = listCivicsClips({ edition, accent });
        expect(clips).toHaveLength(bank.items.length);
      }
    }
  });

  it('catalog entries match both civics banks and every file is a valid WAV', () => {
    const catalog = loadCivicsCatalog();
    for (const edition of CIVICS_EDITIONS) {
      const bank = readBank(edition);
      const byId = new Map(bank.items.map((item) => [item.id, item]));
      const editionEntries = catalog.filter((entry) => entry.edition === edition);

      for (const entry of editionEntries) {
        const item = byId.get(entry.id);
        expect(item, `${edition} ${entry.id} exists in bank`).toBeTruthy();
        expect(entry.number).toBe(item!.number);
        expect(entry.question).toBe(item!.question);
        expect(entry.wav_path).not.toMatch(/\\/);
        expect(fs.existsSync(path.join(getCivicsCatalogDir(), entry.wav_path))).toBe(true);

        const buffer = fs.readFileSync(path.join(getCivicsCatalogDir(), entry.wav_path));
        expect(buffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
        expect(buffer.subarray(8, 12).toString('ascii')).toBe('WAVE');
        expect(buffer.readUInt16LE(22)).toBe(1); // mono
        expect(buffer.readUInt32LE(24)).toBe(24000); // 24 kHz
        expect(buffer.readUInt16LE(34)).toBe(16); // 16-bit PCM
        expect(buffer.length).toBeGreaterThan(44);
      }

      const catalogIds = new Set(editionEntries.map((entry) => entry.id));
      for (const itemId of byId.keys()) {
        expect(catalogIds.has(itemId), `${edition} ${itemId} has a clip`).toBe(true);
      }
    }
  });

  it('every spoken_answer for a static bank item is accepted by the production matcher', () => {
    const catalog = loadCivicsCatalog();
    const answersById = new Map<string, string[]>();
    for (const edition of CIVICS_EDITIONS) {
      for (const item of readBank(edition).items) {
        answersById.set(item.id, item.acceptableAnswers ?? []);
      }
    }

    let gradedClips = 0;
    let dynamicClips = 0;
    for (const entry of catalog) {
      const acceptable = answersById.get(entry.id) ?? [];
      if (acceptable.length === 0) {
        dynamicClips += 1;
        continue;
      }
      expect(
        answerInBank(entry.spoken_answer, acceptable),
        `${entry.edition} ${entry.id} (${entry.accent}): ${entry.spoken_answer}`,
      ).toBe(true);
      gradedClips += 1;
    }
    expect(gradedClips).toBe(1050);
    expect(dynamicClips).toBe(90);
  });

  it('resolves a clip by edition, item id, and accent', () => {
    expect(getCivicsClip('2008-100', '2008-001', 'us_english')).toMatchObject({
      edition: '2008-100',
      id: '2008-001',
      accent: 'us_english',
      number: 1,
      question: 'What is the supreme law of the land?',
    });
    expect(getCivicsClip('2020-128', 'q-002', 'arabic')).toMatchObject({
      edition: '2020-128',
      id: 'q-002',
      accent: 'arabic',
      number: 2,
    });
  });

  it('fails loudly for an unknown clip instead of returning silence', () => {
    expect(() => getCivicsClip('2020-128', 'q-999', 'us_english')).toThrow(
      /No civics clip for (corpus answers )?edition 2020-128 item q-999 accent us_english/,
    );
  });

  it('cross-checks the answer catalog question text against the question catalog', () => {
    const questions = loadCivicsCatalog('questions');
    const questionById = new Map(questions.map((entry) => [`${entry.edition}:${entry.id}`, entry]));
    for (const answerEntry of loadCivicsCatalog('answers')) {
      const key = `${answerEntry.edition}:${answerEntry.id}`;
      const questionEntry = questionById.get(key);
      expect(questionEntry, `${key} exists in the questions catalog`).toBeTruthy();
      expect(answerEntry.question).toBe(questionEntry!.question);
    }
  });
});

const hasQuestionsCorpus = hasCivicsCorpus('questions');

// ALLOW_SKIP: local-only generated civics question corpus at tests/fixtures/audio/civics-questions; restore it or set CIVICS_AUDIO_DIR to run these catalog/WAV checks.
describe.skipIf(!hasQuestionsCorpus)('shared civics question clips fixture', () => {
  it('has one narration clip per bank question in both editions', () => {
    const catalog = loadCivicsCatalog('questions');
    expect(catalog).toHaveLength(228);
    expect(listCivicsClips({}, 'questions')).toHaveLength(228);
    expect(listCivicsClips({ edition: '2008-100' }, 'questions')).toHaveLength(100);
    expect(listCivicsClips({ edition: '2020-128' }, 'questions')).toHaveLength(128);
    expect(listCivicsClips({ accent: 'us_english' }, 'questions')).toHaveLength(228);
    expect(listCivicsClips({ accent: 'arabic' }, 'questions')).toHaveLength(0);
  });

  it('catalog entries match both civics banks and every question file is a valid WAV', () => {
    const catalogDir = getCivicsCatalogDir('questions');
    for (const edition of CIVICS_EDITIONS) {
      const bank = readBank(edition);
      const byId = new Map(bank.items.map((item) => [item.id, item]));
      const editionEntries = loadCivicsCatalog('questions').filter((entry) => entry.edition === edition);
      expect(editionEntries).toHaveLength(bank.items.length);

      for (const entry of editionEntries) {
        const item = byId.get(entry.id);
        expect(item, `${edition} ${entry.id} exists in bank`).toBeTruthy();
        expect(entry.number).toBe(item!.number);
        expect(entry.question).toBe(item!.question);
        // Narration drops USCIS internal bracketed notes (e.g. 2008-087), so
        // compare against the bank question with bracketed notes removed.
        const spokenQuestion = item!.question.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
        expect(entry.spoken_answer).toBe(spokenQuestion);
        expect(entry.wav_path).not.toMatch(/\\/);

        const buffer = fs.readFileSync(path.join(catalogDir, entry.wav_path));
        expect(buffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
        expect(buffer.subarray(8, 12).toString('ascii')).toBe('WAVE');
        expect(buffer.readUInt16LE(22)).toBe(1); // mono
        expect(buffer.readUInt32LE(24)).toBe(24000); // 24 kHz
        expect(buffer.readUInt16LE(34)).toBe(16); // 16-bit PCM
        expect(buffer.length).toBeGreaterThan(44);
      }
    }
  });

  it('resolves question clips, returns base64, and fails loudly when missing', () => {
    const clip = getCivicsClip('2020-128', 'q-127', 'us_english', 'questions');
    expect(clip.question).toBe('What is Memorial Day?');
    expect(clip.spoken_answer).toBe('What is Memorial Day?');
    expect(fs.existsSync(clip.absolutePath)).toBe(true);

    const base64 = getCivicsClipBase64('2020-128', 'q-127', 'us_english', 'questions');
    expect(Buffer.from(base64, 'base64').equals(fs.readFileSync(clip.absolutePath))).toBe(true);

    expect(() => getCivicsClip('2020-128', 'q-999', 'us_english', 'questions')).toThrow(
      /No civics clip for corpus questions edition 2020-128 item q-999 accent us_english/,
    );
    expect(() => getCivicsClip('2020-128', 'q-127', 'arabic', 'questions')).toThrow(
      /No civics clip for corpus questions edition 2020-128 item q-127 accent arabic/,
    );
  });
});

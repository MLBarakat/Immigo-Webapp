import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const CIVICS_BANK_FILES = [
  'amplify/functions/transcript/civics-bank.2008-100.json',
  'amplify/functions/transcript/civics-bank.2020-128.json',
] as const;

interface CivicsBank {
  items: Array<{
    id: string;
    acceptableAnswers?: string[];
  }>;
}

/** Load acceptable answers for every item across both supported civics editions. */
export function loadBankAnswers(rootDir = process.cwd()): Map<string, string[]> {
  const answers = new Map<string, string[]>();
  for (const relativePath of CIVICS_BANK_FILES) {
    const bank = JSON.parse(readFileSync(resolve(rootDir, relativePath), 'utf-8')) as CivicsBank;
    for (const item of bank.items) {
      if (Array.isArray(item.acceptableAnswers)) {
        answers.set(item.id, item.acceptableAnswers);
      }
    }
  }
  return answers;
}

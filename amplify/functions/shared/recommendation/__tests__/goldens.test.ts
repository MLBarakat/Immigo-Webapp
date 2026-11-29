// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computePlan } from '../index';
import type { LearnerSnapshot, ReasonCode } from '../types';

interface Persona {
  id: string;
  engineVersion: string;
  snapshot: LearnerSnapshot;
  expected: {
    stage: string;
    formatId?: string;
    primary: { type: string; params: { mode?: string; questionCount?: number } };
    focus: { all: boolean; categoryIds?: string[] };
    topReasonCodes: ReasonCode[];
  };
}

const personaDirectory = join(process.cwd(), 'amplify/functions/shared/recommendation/__tests__/fixtures/personas');
const personas = readdirSync(personaDirectory)
  .filter((file) => file.endsWith('.json'))
  .sort()
  .map((file) => JSON.parse(readFileSync(join(personaDirectory, file), 'utf8')) as Persona);

describe('recommendation golden personas', () => {
  it('pins every Appendix D persona to the engine version', () => {
    expect(personas.length).toBeGreaterThanOrEqual(15);
    for (const persona of personas) {
      const plan = computePlan(persona.snapshot);
      expect(plan.engineVersion, persona.id).toBe(persona.engineVersion);
      expect(plan.stage.id, persona.id).toBe(persona.expected.stage);
      expect(plan.primary.type, persona.id).toBe(persona.expected.primary.type);
      if (persona.expected.primary.params.mode) {
        expect(plan.primary.params.mode, persona.id).toBe(persona.expected.primary.params.mode);
      }
      if (persona.expected.primary.params.questionCount) {
        expect(plan.primary.params.questionCount, persona.id).toBe(persona.expected.primary.params.questionCount);
      }
      expect(plan.sessionPlan.focus.all, persona.id).toBe(persona.expected.focus.all);
      if (persona.expected.focus.categoryIds) {
        expect(plan.sessionPlan.focus.categoryIds, persona.id)
          .toEqual(persona.expected.focus.categoryIds);
      }
      if (!persona.expected.focus.all) {
        expect(plan.sessionPlan.focus.categoryIds.length, persona.id).toBeGreaterThan(0);
      }
      const codes = new Set([
        ...plan.primary.reasons.map((reason) => reason.code),
        ...plan.reasons.map((reason) => reason.code),
      ]);
      for (const code of persona.expected.topReasonCodes) {
        expect(codes.has(code), `${persona.id} ${code}`).toBe(true);
      }
      if (persona.expected.formatId) {
        expect(plan.examFormat.poolKind, persona.id).toBe('special_65_20');
      }
    }
  });
});

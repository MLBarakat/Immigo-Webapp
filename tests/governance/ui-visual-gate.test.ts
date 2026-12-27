import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Phase 5 visual QA gate (plan §9.2, §9.4, N-13, UI-VISUAL-01).
 *
 * Locks the baseline approval protocol (D7), the pinned Playwright image
 * version, the PR visual job and the visual QA doc. It does not render
 * screenshots; the visual baselines are rendered in the pinned Docker image.
 */

const root = resolve(__dirname, '../..');
const scriptPath = resolve(root, 'scripts/check-visual-baseline-change.mjs');
const workflowPath = resolve(root, '.github/workflows/ui-agent.yml');
const docPath = resolve(root, 'docs/ui-spec/07-visual-qa.md');
const acceptancePath = resolve(root, 'tests/ui-agent/ui-acceptance.json');
const visualSpecPath = resolve(root, 'tests/ui-agent/specs/visual/visual.spec.ts');
const screenshotDir = resolve(root, 'tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts');
const playwrightPkgPath = resolve(root, 'node_modules/@playwright/test/package.json');

function runGate(args: string[]): { status: number; output: string } {
  return (() => {
    try {
      const output = execFileSync(process.execPath, [scriptPath, ...args], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PR_LABELS: '', PR_BODY: '', VISUAL_CHANGED_FILES: '' },
      });
      return { status: 0, output };
    } catch (error) {
      const failure = error as { status?: number; stdout?: string; stderr?: string };
      return {
        status: failure.status ?? 1,
        output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
      };
    }
  })();
}

describe('visual baseline approval protocol (D7)', () => {
  it('passes when no screenshot file changed', () => {
    const result = runGate([
      '--changed-files',
      'src/components/ui/Button.tsx,docs/ui-spec/PROGRESS.md',
    ]);
    expect(result.status).toBe(0);
    expect(result.output).toContain('No screenshot baseline changes');
  });

  it('fails when a baseline changed without the visual-change label', () => {
    const result = runGate([
      '--changed-files',
      'tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts/desktop-light-daily-brief-ui-visual.png',
      '--labels',
      'bugfix',
    ]);
    expect(result.status).toBe(1);
    expect(result.output).toContain('visual-change');
  });

  it('fails when the label is present but there is no spec change or C3 note', () => {
    const result = runGate([
      '--changed-files',
      'tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts/desktop-light-daily-brief-ui-visual.png,src/components/ui/Button.tsx',
      '--labels',
      'visual-change',
      '--note',
      'Update baselines',
    ]);
    expect(result.status).toBe(1);
    expect(result.output).toContain('spec change');
  });

  it('passes with the visual-change label and a linked UI spec change', () => {
    const result = runGate([
      '--changed-files',
      'tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts/desktop-light-daily-brief-ui-visual.png,docs/ui-spec/03-layout-and-responsive.md',
      '--labels',
      'visual-change,ui',
    ]);
    expect(result.status).toBe(0);
    expect(result.output).toContain('ok');
  });

  it('passes with the visual-change label and a C3 note in the PR body', () => {
    const result = runGate([
      '--changed-files',
      'tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts/desktop-light-daily-brief-ui-visual.png',
      '--labels',
      'visual-change',
      '--note',
      'C3: approved token change for card headers',
    ]);
    expect(result.status).toBe(0);
    expect(result.output).toContain('ok');
  });
});

describe('pinned visual renderer and CI wiring', () => {
  it('pins the Playwright image version to the installed @playwright/test version', () => {
    const installed = (JSON.parse(readFileSync(playwrightPkgPath, 'utf8')) as { version: string }).version;
    const workflow = readFileSync(workflowPath, 'utf8');
    const manualDoc = readFileSync(docPath, 'utf8');
    const readme = readFileSync(resolve(root, 'tests/ui-agent/README.md'), 'utf8');
    const imageReference = `mcr.microsoft.com/playwright:v${installed}-jammy`;
    expect(workflow).toContain(imageReference);
    expect(manualDoc).toContain(imageReference);
    expect(readme).toContain(imageReference);
  });

  it('runs the ui-visual project and the baseline policy check in the PR workflow', () => {
    const workflow = readFileSync(workflowPath, 'utf8');
    expect(workflow).toContain('--project=ui-visual');
    expect(workflow).toContain('PW_VISUAL_WS');
    expect(workflow).toContain('scripts/check-visual-baseline-change.mjs');
  });

  it('names each visual test with the scenario ID, spec ID and version', () => {
    const spec = readFileSync(visualSpecPath, 'utf8');
    const titles = [...spec.matchAll(/test\(\s*'([^']+)'/g)].map((match) => match[1]);
    expect(titles.length).toBeGreaterThanOrEqual(5);
    for (const title of titles) {
      expect(title).toMatch(/VIS-01.*UI-VISUAL-01 v1/);
    }
    const baselines = readdirSync(screenshotDir).filter((name) => name.endsWith('.png')).sort();
    expect(baselines.length).toBe(12);
  });
});

describe('visual QA contract doc (UI-VISUAL-01)', () => {
  const doc = readFileSync(docPath, 'utf8');
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(doc)?.[1] ?? '';
  const field = (key: string): string =>
    new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontMatter)?.[1].trim() ?? '';

  it('declares the front matter and links the VIS-01 scenario', () => {
    expect(field('id')).toBe('UI-VISUAL-01');
    expect(field('status')).toBe('Draft');
    expect(field('scenarios')).toContain('VIS-01');
    const acceptance = JSON.parse(readFileSync(acceptancePath, 'utf8')) as {
      scenarios: Array<{ id: string; uiSpec?: string }>;
    };
    const visual = acceptance.scenarios.find((scenario) => scenario.id === 'VIS-01');
    expect(visual?.uiSpec).toBe('UI-VISUAL-01');
  });

  it('lists all four visual tiers, the baseline protocol and the gallery rule', () => {
    for (const required of [
      'Smoke',
      'Targeted',
      'Nightly',
      'Release',
      'visual-change',
      'gallery',
      'Firefox',
      'CLS',
      'INP',
      'LCP',
    ]) {
      expect(doc).toContain(required);
    }
  });
});

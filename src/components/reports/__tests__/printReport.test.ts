// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildPrintDocument } from '../printReport';
import { activeFacts } from '../../../../tests/fixtures/reportFacts';

const report = {
  id: 'report-1',
  date: '2026-12-04',
  report_markdown:
    '## Recorded Civics Results\n- Questions graded: 5\n- Correct: 3\n\n## What to Practice Next\n- Suggested mode: Practice\n\n---\n*Disclaimer: ImmiGO is not affiliated with USCIS.*',
};

const factsReport = {
  id: 'report-2',
  date: '2026-12-08',
  report_markdown: '## Recorded Civics Results\n- Questions graded: 14\n- Correct: 10',
  report_facts: activeFacts,
};

describe('buildPrintDocument', () => {
  it('sets lang and dir from the current locale and direction', () => {
    const en = buildPrintDocument(report, 'en-US', 'ltr');
    expect(en).toContain('<html lang="en-US" dir="ltr">');

    const ar = buildPrintDocument(report, 'ar-SA', 'rtl');
    expect(ar).toContain('<html lang="ar-SA" dir="rtl">');
  });

  it('uses no <pre> tag and renders markdown as real structure', () => {
    const html = buildPrintDocument(report, 'en-US', 'ltr');
    expect(html).not.toContain('<pre>');
    expect(html).toContain('<h2>Recorded Civics Results</h2>');
    expect(html).toContain('<li>Questions graded: 5</li>');
    expect(html).toContain('<li>Correct: 3</li>');
    expect(html).toContain('<li>Suggested mode: Practice</li>');
    expect(html).toContain('<hr>');
  });

  it('includes the same report revision as the viewer', () => {
    const html = buildPrintDocument(report, 'en-US', 'ltr');
    const other = buildPrintDocument(
      { ...report, id: 'other', report_markdown: '## Different report' },
      'en-US',
      'ltr',
    );
    expect(html).toContain('Recorded Civics Results');
    expect(html).not.toContain('Different report');
    expect(other).toContain('Different report');
  });

  it('escapes user text so it cannot become markup', () => {
    const xssReport = { ...report, report_markdown: '## Recorded Civics Results\n- <script>alert(1)</script>' };
    const html = buildPrintDocument(xssReport, 'en-US', 'ltr');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('renders the same static SVG charts and tables when facts are valid', () => {
    const html = buildPrintDocument(factsReport, 'en-US', 'ltr');
    expect(html).toContain('<svg');
    expect(html).toContain('<table');
    expect(html).toContain('Today at a glance');
    expect(html).toContain('Your question bank over time');
    expect(html).toContain('Show as table');
    expect(html).toContain('34');
    expect(html).toContain('Questions graded: 14');
  });

  it('keeps lang, dir and escaping with facts present', () => {
    const html = buildPrintDocument(
      {
        ...factsReport,
        report_markdown: '## Recorded Civics Results\n- <img src=x onerror=alert(1)>',
      },
      'ar-SA',
      'rtl',
    );
    expect(html).toContain('<html lang="ar-SA" dir="rtl">');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('<svg');
  });

  it('stays markdown-only without facts', () => {
    const html = buildPrintDocument({ ...report, report_facts: null }, 'en-US', 'ltr');
    expect(html).not.toContain('<svg');
    expect(html).toContain('<h2>Recorded Civics Results</h2>');
  });
});

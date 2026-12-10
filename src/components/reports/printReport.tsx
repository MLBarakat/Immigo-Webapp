// @vitest-environment node
import type { ProgressReport } from '../../services/liveProgressService';
import { renderToStaticMarkup } from 'react-dom/server';
import enUS from '../../i18n/locales/en-US/conversation.json';
import esES from '../../i18n/locales/es-ES/conversation.json';
import frFR from '../../i18n/locales/fr-FR/conversation.json';
import arSA from '../../i18n/locales/ar-SA/conversation.json';
import { parseReportFacts, type ReportFactsV1 } from '../../types/reportFacts';
import { buildReportFactsSections, type ReportCopyFn } from './reportFactsSections';
import { readReportNarrative } from './reportNarrative';

function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (character) =>
    character === '&' ? '&amp;' : character === '<' ? '&lt;' : '&gt;',
  );
}

function inlineToHtml(text: string): string {
  const tokens = text.split(/(\*\*[^*]+?\*\*|\*[^*]+?\*)/);
  return tokens
    .map((token) => {
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        return `<strong>${escapeHtml(token.slice(2, -2))}</strong>`;
      }
      if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
        return `<em>${escapeHtml(token.slice(1, -1))}</em>`;
      }
      return escapeHtml(token);
    })
    .join('');
}

function renderMarkdownToHtml(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const parts: string[] = [];
  let listItems: string[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length) {
      parts.push(`<p>${inlineToHtml(paraLines.join(' '))}</p>`);
      paraLines = [];
    }
  };
  const flushList = () => {
    if (listItems.length) {
      parts.push(`<ul>${listItems.join('')}</ul>`);
      listItems = [];
    }
  };

  for (const line of lines) {
    if (/^##\s/.test(line)) {
      flushPara();
      flushList();
      parts.push(`<h2>${inlineToHtml(line.slice(3))}</h2>`);
    } else if (/^-\s/.test(line)) {
      flushPara();
      listItems.push(`<li>${inlineToHtml(line.slice(2))}</li>`);
    } else if (/^---+\s*$/.test(line)) {
      flushPara();
      flushList();
      parts.push('<hr>');
    } else if (line.trim() === '') {
      flushPara();
      flushList();
    } else {
      paraLines.push(line);
    }
  }
  flushPara();
  flushList();

  return parts.join('\n');
}

// ── Localized copy for print ────────────────────────────────────────────────
// Print renders outside React/i18n, so it reads the same locale files the app
// uses and interpolates `{{placeholder}}` the way i18next does for these keys.
type ConversationCopy = Record<string, unknown>;

const LOCALE_COPY: Record<string, ConversationCopy> = {
  'en-US': enUS as unknown as ConversationCopy,
  'es-ES': esES as unknown as ConversationCopy,
  'fr-FR': frFR as unknown as ConversationCopy,
  'ar-SA': arSA as unknown as ConversationCopy,
};

function readPath(source: unknown, path: string): string | null {
  let node: unknown = source;
  for (const part of path.split('.')) {
    if (!node || typeof node !== 'object') return null;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : null;
}

function interpolate(template: string, options?: Record<string, unknown>): string {
  if (!options) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    options[key] === undefined ? match : String(options[key]),
  );
}

function printCopy(language: string): ReportCopyFn {
  const locale = language in LOCALE_COPY ? language : 'en-US';
  return (key, options) => {
    const path =
      key === 'charts.showAsTable' ? 'workspace.charts.showAsTable' : `workspace.report.${key}`;
    const value =
      readPath(LOCALE_COPY[locale], path) ?? readPath(LOCALE_COPY['en-US'], path) ?? key;
    return interpolate(value, options);
  };
}

/** Builds the static chart/tables block for a report with valid facts. */
function buildFactsHtml(report: ProgressReport, facts: ReportFactsV1, language: string): string {
  const copy = printCopy(language);
  const sections = buildReportFactsSections(facts, copy, { tableOpen: true });
  const narrative = readReportNarrative(report.report_markdown, facts.language);

  const html = sections.map(
    (section) => `
    <section class="break-inside-avoid mb-4" data-report-section="${escapeHtml(section.id)}">
      <h3>${escapeHtml(section.heading)}</h3>
      ${renderToStaticMarkup(<>{section.node}</>)}
    </section>`,
  );

  html.push(`
    <section class="break-inside-avoid mb-4" data-report-section="what-went-well">
      <h3>${escapeHtml(copy('headings.whatWentWell'))}</h3>
      ${narrative.intro ? renderMarkdownToHtml(narrative.intro) : ''}
    </section>`);

  if (narrative.next) {
    html.push(`
    <section class="break-inside-avoid mb-4" data-report-section="what-to-practice-next">
      <h3>${escapeHtml(copy('headings.whatToPracticeNext'))}</h3>
      ${renderMarkdownToHtml(narrative.next)}
    </section>`);
  }

  if (narrative.missed) {
    html.push(`
    <section class="break-inside-avoid mb-4" data-report-section="missed-questions">
      <h3>${escapeHtml(copy('headings.missed'))}</h3>
      ${renderMarkdownToHtml(narrative.missed)}
    </section>`);
  }

  return html.join('\n');
}

/**
 * Builds the standalone print document for a progress report.
 *
 * - `lang` / `dir` come from the current locale and direction.
 * - `@page` margins and `break-inside: avoid` keep sections intact.
 * - No `<pre>`: the markdown is rendered as real HTML structure.
 * - All user text is escaped, so nothing from the report can become markup.
 * - When `report_facts` is valid, static SVG charts and tables are embedded.
 */
export function buildPrintDocument(report: ProgressReport, lang: string, dir: string): string {
  const body = renderMarkdownToHtml(report.report_markdown);
  const formattedDate = new Date(`${report.date}T00:00:00`).toLocaleDateString(lang);

  const facts = parseReportFacts(report.report_facts ?? null);
  const factsBlock = facts
    ? `<div class="report-facts-block">${buildFactsHtml(report, facts, lang)}</div>`
    : '';

  return [
    '<!doctype html>',
    `<html lang="${escapeHtml(lang)}" dir="${escapeHtml(dir)}">`,
    '<head><meta charset="utf-8">',
    `<title>ImmiGO - Progress Report - ${escapeHtml(formattedDate)}</title>`,
    '<style>',
    '@page { margin: 2cm; }',
    'body { font-family: Arial, sans-serif; color: #172b4d; margin: 0; line-height: 1.6; }',
    'h1 { font-size: 22px; border-bottom: 1px solid #cbd5e1; padding-bottom: 8px; }',
    'h2 { font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 20px; }',
    'h3 { font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-top: 16px; }',
    'p { margin: 0 0 10px; }',
    'ul { margin: 0 0 10px 20px; }',
    'li { margin: 0 0 4px; }',
    'hr { border: 0; border-top: 1px solid #cbd5e1; margin: 16px 0; }',
    '.break-inside-avoid { break-inside: avoid; }',
    '.report-facts-block { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin: 16px 0; background: #f8fafc; }',
    '@media print { body { margin: 0; } }',
    '</style></head>',
    '<body>',
    '<h1>ImmiGO - Progress Report</h1>',
    `<p>${escapeHtml(formattedDate)}</p>`,
    '<div class="break-inside-avoid">',
    body,
    factsBlock,
    '</div>',
    '</body></html>',
  ].join('\n');
}

/**
 * Opens a print window for the report. The viewer and print use the same
 * report object (the same `report_markdown` revision).
 */
export function printReport(report: ProgressReport, lang: string, dir: string): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  printWindow.opener = null;
  printWindow.document.write(buildPrintDocument(report, lang, dir));
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

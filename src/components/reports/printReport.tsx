import type { ProgressReport } from '../../services/liveProgressService';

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

/**
 * Builds the standalone print document for a progress report.
 *
 * - `lang` / `dir` come from the current locale and direction.
 * - `@page` margins and `break-inside: avoid` keep sections intact.
 * - No `<pre>`: the markdown is rendered as real HTML structure.
 * - All user text is escaped, so nothing from the report can become markup.
 */
export function buildPrintDocument(report: ProgressReport, lang: string, dir: string): string {
  const body = renderMarkdownToHtml(report.report_markdown);
  const formattedDate = new Date(`${report.date}T00:00:00`).toLocaleDateString(lang);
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
    'p { margin: 0 0 10px; }',
    'ul { margin: 0 0 10px 20px; }',
    'li { margin: 0 0 4px; }',
    'hr { border: 0; border-top: 1px solid #cbd5e1; margin: 16px 0; }',
    '.break-inside-avoid { break-inside: avoid; }',
    '@media print { body { margin: 0; } }',
    '</style></head>',
    '<body>',
    '<h1>ImmiGO - Progress Report</h1>',
    `<p>${escapeHtml(formattedDate)}</p>`,
    '<div class="break-inside-avoid">',
    body,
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

// F-08 PR-3: the qualitative narrative inside a stored report.
//
// The aggregator writes the model's qualitative text first, then deterministic
// localized sections (see `amplify/functions/aggregateSession/reportCopy.ts`).
// The charted viewer draws the recorded numbers itself, so it only re-uses the
// qualitative intro plus the "what to practice next" and "missed" sections.
// Matching is by heading text in the report's own language; when a heading is
// absent that section is simply not shown (never synthesized).
import type { ReportLanguage } from '../../types/reportFacts';

interface NarrativeSection {
  heading: string;
  body: string;
}

export interface ReportNarrative {
  intro: string;
  next: string | null;
  missed: string | null;
  disclaimer: string | null;
}

const NEXT_HEADINGS: Record<ReportLanguage, string> = {
  'en-US': 'What to practice next',
  'es-ES': 'Qué practicar después',
  'fr-FR': 'À travailler ensuite',
  'ar-SA': 'ما يجب التدرّب عليه لاحقًا',
};

const MISSED_HEADINGS: Record<ReportLanguage, string> = {
  'en-US': 'Missed or partial questions',
  'es-ES': 'Preguntas falladas o parciales',
  'fr-FR': 'Questions manquées ou partielles',
  'ar-SA': 'أسئلة خاطئة أو جزئية',
};

/** Splits a constrained report markdown into its leading text and `##` sections. */
export function splitReportMarkdown(markdown: string): {
  intro: string;
  sections: NarrativeSection[];
} {
  const lines = markdown.split(/\r?\n/);
  const introLines: string[] = [];
  const sections: NarrativeSection[] = [];
  let current: NarrativeSection | null = null;

  for (const line of lines) {
    if (/^##\s/.test(line)) {
      if (current) sections.push({ heading: current.heading, body: current.body.trim() });
      current = { heading: line.slice(3).trim(), body: '' };
      continue;
    }
    if (current) {
      current.body += `${line}\n`;
    } else {
      introLines.push(line);
    }
  }
  if (current) sections.push({ heading: current.heading, body: current.body.trim() });

  return { intro: introLines.join('\n').trim(), sections };
}

export function readReportNarrative(
  markdown: string,
  language: ReportLanguage,
): ReportNarrative {
  const { intro, sections } = splitReportMarkdown(markdown);
  const find = (heading: string): string | null =>
    sections.find((section) => section.heading === heading)?.body.trim() || null;
  const disclaimerLine = markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .reverse()
    .find((line) => /^\*[^*].*\*$/.test(line));

  return {
    intro,
    next: find(NEXT_HEADINGS[language] ?? NEXT_HEADINGS['en-US']),
    missed: find(MISSED_HEADINGS[language] ?? MISSED_HEADINGS['en-US']),
    disclaimer: disclaimerLine ? disclaimerLine.slice(1, -1) : null,
  };
}

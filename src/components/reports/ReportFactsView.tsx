// F-08 PR-3: the charted body of the daily report.
//
// Sections and numbers come from `report_facts` through the shared builder, so
// the viewer, the print document and the tests draw the same thing. The
// qualitative narrative (server text) is inserted around the recorded results;
// nothing on this screen is computed from the client's own session.
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';
import { ReportMarkdown } from './ReportMarkdown';
import { buildReportFactsSections } from './reportFactsSections';
import { readReportNarrative } from './reportNarrative';
import type { ProgressReport } from '../../services/liveProgressService';
import type { ReportFactsV1 } from '../../types/reportFacts';

interface ReportFactsViewProps {
  report: ProgressReport;
  facts: ReportFactsV1;
  isToday: boolean;
  onStartPractice?: () => void;
  onTableToggle: (blockId: string) => void;
}

export function ReportFactsView({
  report,
  facts,
  isToday,
  onStartPractice,
  onTableToggle,
}: ReportFactsViewProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();

  const copy = (key: string, options?: Record<string, unknown>) =>
    (key === 'charts.showAsTable'
      ? t('workspace.charts.showAsTable')
      : t(`workspace.report.${key}`, options)) as string;

  const sections = buildReportFactsSections(facts, copy, {
    onTableToggle: (blockId) => onTableToggle(blockId),
  });
  const narrative = readReportNarrative(report.report_markdown, facts.language);
  const showPracticeNext = Boolean(narrative.next) || (isToday && Boolean(onStartPractice));

  return (
    <div dir={direction} className="report-facts flex flex-col gap-5">
      {sections.map((section) => (
        <section key={section.id} data-report-section={section.id} className="break-inside-avoid">
          <h3 className="mb-1 mt-0 text-xs font-semibold text-deep-navy dark:text-gray-100">
            {section.heading}
          </h3>
          {section.node}
        </section>
      ))}

      <section data-report-section="what-went-well" className="break-inside-avoid">
        <h3 className="mb-1 mt-0 text-xs font-semibold text-deep-navy dark:text-gray-100">
          {copy('headings.whatWentWell')}
        </h3>
        {narrative.intro ? (
          <div className="text-[11px]">
            <ReportMarkdown markdown={narrative.intro} />
          </div>
        ) : null}
      </section>

      {showPracticeNext && (
        <section data-report-section="what-to-practice-next" className="break-inside-avoid">
          <h3 className="mb-1 mt-0 text-xs font-semibold text-deep-navy dark:text-gray-100">
            {copy('headings.whatToPracticeNext')}
          </h3>
          {narrative.next ? (
            <div className="text-[11px]">
              <ReportMarkdown markdown={narrative.next} />
            </div>
          ) : null}
          {isToday && onStartPractice && (
            <button
              type="button"
              onClick={onStartPractice}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-art-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-art-blue-700 dark:bg-art-blue-700 dark:hover:bg-art-blue-600"
            >
              {copy('startPractice')}
            </button>
          )}
        </section>
      )}

      {narrative.missed && (
        <section data-report-section="missed-questions" className="break-inside-avoid">
          <details className="rounded-lg border border-immigo-gray-200 p-2 dark:border-gray-700">
            <summary className="cursor-pointer text-xs font-semibold text-deep-navy dark:text-gray-100">
              {copy('headings.missed')}
            </summary>
            <div className="mt-1 text-[11px]">
              <ReportMarkdown markdown={narrative.missed} />
            </div>
          </details>
        </section>
      )}

      {narrative.disclaimer && (
        <p className="mt-1 text-[10px] text-immigo-gray-400 dark:text-gray-500">
          {narrative.disclaimer}
        </p>
      )}
    </div>
  );
}

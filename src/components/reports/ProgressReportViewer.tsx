// PR-3 (F-08): Daily Report viewer with chart sections.
//
// Desktop: max-w-3xl modal. Mobile: full-screen sheet.
// When report_facts is valid, renders chart sections in the approved order.
// When facts are null/invalid, renders markdown only (old reports unchanged).
import { useCallback, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { analytics } from '../../analytics';
import { ReportMarkdown } from './ReportMarkdown';
import { ReportFactsView } from './ReportFactsView';
import { parseReportFacts } from '../../types/reportFacts';
import type { ProgressReport } from '../../services/liveProgressService';

const DESIGN_VERSION = 1;

interface ProgressReportViewerProps {
  report: ProgressReport;
  onClose: () => void;
  onPrint: (report: ProgressReport) => void;
  isMobile: boolean;
  /** When true, the "Start practice" CTA is shown for today's report. */
  isToday?: boolean;
  /** Starts practice mode for today's report. */
  onStartPractice?: () => void;
}

export function ProgressReportViewer({
  report,
  onClose,
  onPrint,
  isMobile,
  isToday = false,
  onStartPractice,
}: ProgressReportViewerProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const containerRef = useFocusTrap(true);
  // A malformed block is treated exactly like a report without facts: the
  // stored markdown renders, and no chart invents a number.
  const facts = parseReportFacts(report.report_facts ?? null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Analytics: report_opened with has_facts, design_version, account_date only.
  useEffect(() => {
    analytics.track('report_opened', {
      has_facts: Boolean(facts),
      design_version: DESIGN_VERSION,
      account_date: report.date,
    });
  }, [report.date, facts]);

  const formattedDate = new Date(`${report.date}T00:00:00`).toLocaleDateString(i18n.language);
  const handlePrint = useCallback(() => {
    analytics.track('report_printed', {
      has_facts: Boolean(facts),
      design_version: DESIGN_VERSION,
      account_date: report.date,
    });
    onPrint(report);
  }, [facts, onPrint, report]);

  const handleTableToggle = useCallback(
    (blockId: string) => {
      analytics.track('report_table_toggled', {
        block_id: blockId,
        design_version: DESIGN_VERSION,
        account_date: report.date,
      });
    },
    [report.date]
  );

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-modal flex items-center justify-center bg-deep-navy/50 p-4"
      role="presentation"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="progress-report-viewer-title"
        className={`
          flex flex-col rounded-xl bg-star-white shadow-xl outline-none ${
            isMobile
              ? 'fixed inset-0 h-full w-full max-h-full'
              : 'mx-auto my-4 max-w-3xl w-full'
          }
        `}
      >
        <header
          className={`flex items-center justify-between border-b border-immigo-gray-200 px-5 py-4 ${
            isMobile ? 'sticky top-0 z-panelHeader bg-star-white/95 backdrop-blur' : ''
          }`}
        >
          <div>
            <h2 id="progress-report-viewer-title" className="font-bold text-deep-navy">
              {t('workspace.left.reportTitle')}
            </h2>
            <p className="text-xs text-immigo-gray-500">{formattedDate}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-immigo-gray-600 hover:bg-immigo-gray-100"
            >
              <Download className="w-4 h-4" />
              {t('workspace.left.printSavePdf')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-immigo-gray-600 hover:bg-immigo-gray-100"
            >
              <X className="w-4 h-4" />
              {t('workspace.left.close')}
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-5 text-immigo-gray-700 dark:text-gray-300">
          {facts ? (
            <ReportFactsView
              report={report}
              facts={facts}
              isToday={isToday}
              onStartPractice={onStartPractice}
              onTableToggle={handleTableToggle}
            />
          ) : (
            <ReportMarkdown markdown={report.report_markdown} />
          )}
        </div>
      </section>
    </div>
  );
}

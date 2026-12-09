import { useCallback, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ReportMarkdown } from './ReportMarkdown';
import type { ProgressReport } from '../../services/liveProgressService';

interface ProgressReportViewerProps {
  report: ProgressReport;
  onClose: () => void;
  onPrint: (report: ProgressReport) => void;
  isMobile: boolean;
}

export function ProgressReportViewer({
  report,
  onClose,
  onPrint,
  isMobile,
}: ProgressReportViewerProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const containerRef = useFocusTrap(true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const formattedDate = new Date(`${report.date}T00:00:00`).toLocaleDateString(i18n.language);
  const handlePrint = useCallback(() => onPrint(report), [onPrint, report]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-modal flex items-center justify-center bg-deep-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-report-viewer-title"
      onClick={onClose}
    >
      <section
        className={`
          flex flex-col rounded-xl bg-star-white shadow-xl outline-none ${
            isMobile
              ? 'fixed inset-0 h-full w-full max-h-full'
              : 'mx-auto my-4 max-w-2xl w-full'
          }
        `}
        onClick={(event) => event.stopPropagation()}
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
          <ReportMarkdown markdown={report.report_markdown} />
        </div>
      </section>
    </div>
  );
}

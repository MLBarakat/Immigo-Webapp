import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';
import type { ProgressReport } from '../../services/liveProgressService';
import { printReport } from './printReport';

interface ReportArchiveLabels {
  title: string;
  todayInProgress: string;
  final: string;
  updated: string;
  loadMore: string;
  empty: string;
  printSavePdf: string;
}

interface ReportArchiveProps {
  reports: ProgressReport[];
  nextCursor: string | null;
  isLoading: boolean;
  todayDate: string;
  onLoadMore: () => void;
  onSelectReport: (report: ProgressReport) => void;
  onToggle: () => void;
  isOpen: boolean;
  labels: ReportArchiveLabels;
}

export function ReportArchive({
  reports,
  nextCursor,
  isLoading,
  todayDate,
  onLoadMore,
  onSelectReport,
  onToggle,
  isOpen,
  labels,
}: ReportArchiveProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();

  const isToday = (date: string) => date === todayDate;

  return (
    <section className="shrink-0" dir={direction}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`sticky top-0 z-panelHeader w-full shrink-0 flex items-center justify-between bg-star-white px-4 py-2 text-xs font-bold uppercase tracking-widest text-immigo-gray-600 hover:bg-immigo-gray-50 transition-colors dark:bg-gray-800 ${
          direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <span className={`flex items-center gap-1.5 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}>
          <Download className="w-3.5 h-3.5 text-art-blue-600" />
          <span className="text-xs font-semibold text-deep-navy">{labels.title}</span>
        </span>
        {isOpen ? <ChevronUp className="w-3 h-3 text-immigo-gray-500" /> : <ChevronDown className="w-3 h-3 text-immigo-gray-500" />}
      </button>

      {isOpen && (
        <div className="pb-2">
          {isLoading && (
            <p className="text-[11px] text-immigo-gray-500 px-1 py-2" role="status">
              {t('workspace.left.reportsLoading')}
            </p>
          )}
          {reports.length === 0 && !isLoading && (
            <p className="text-[11px] text-immigo-gray-500 px-1 py-2">{labels.empty}</p>
          )}
          <ul className="space-y-1">
            {reports.map((report) => (
              <li key={report.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-immigo-gray-200">
                <button
                  type="button"
                  onClick={() => onSelectReport(report)}
                  className="min-w-0 flex-1 flex items-center gap-2 text-start hover:text-art-blue-700"
                >
                  <span className="block text-xs font-semibold truncate">
                    {new Date(`${report.date}T00:00:00`).toLocaleDateString(i18n.language)}
                  </span>
                  <span className="block text-[10px] text-immigo-gray-500 truncate">
                    {isToday(report.date) ? labels.todayInProgress : labels.final}
                  </span>
                  <span className="block text-[10px] text-immigo-gray-400 truncate">
                    {labels.updated}: {new Date(report.updated_at ?? report.date).toLocaleTimeString(
                      i18n.language,
                      { hour: 'numeric', minute: '2-digit' },
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    void printReport(report, i18n.language, direction);
                  }}
                  aria-label={t('workspace.left.printSavePdf', { date: report.date })}
                  title={t('workspace.left.printSavePdf')}
                  className="p-1 rounded hover:bg-immigo-gray-100 text-immigo-gray-500 hover:text-art-blue-600"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {nextCursor && (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoading}
              className="w-full px-2 py-1.5 text-[11px] font-semibold text-art-blue-700 underline hover:bg-immigo-gray-50 disabled:opacity-50"
            >
              {isLoading ? t('workspace.left.reportsLoading') : labels.loadMore}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

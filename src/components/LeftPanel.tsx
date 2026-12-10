import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Download,
  ExternalLink,
  Video,
} from 'lucide-react';
import { IDENTITY_ICONS } from '../constants/iconRegistry';
import { PanelSection, PanelStack, PanelSubsection, usePanelLayout } from './panels';
import { usePanelHelp } from './help/useHelpContent';
import { printReport } from './reports/printReport';
import { LiveSessionStats, SimulationMode } from '../context/conversationContextTypes';
import {
  fetchProgressReports,
  fetchWeeklyProgressStats,
  type ProgressReport,
} from '../services/liveProgressService';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useDirection } from '../hooks/useDirection';
import { logger } from '../logger';
import type { TestVersion } from '../services/sessionEvaluationService';
import type { RecommendationPanelState } from '../utils/recommendationActions';
import { SessionAnalytics } from './analytics/SessionAnalytics';
import { CategoryMastery, type CategoryMasteryLabels } from './analytics/CategoryMastery';
import { useSessionEvaluation } from '../hooks/useSessionEvaluation';
import { ReportArchive } from './reports/ReportArchive';
import { ProgressReportViewer } from './reports/ProgressReportViewer';
import { ProgressPanel } from './analytics/ProgressPanel';

interface LeftPanelProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  liveStats: LiveSessionStats | null;
  conversationLength: number;
  userId?: string;
  sessionId?: string | null;
  testVersion?: TestVersion;
  recommendationPanel?: RecommendationPanelState | null;
  accountTimezone?: string;
  learningGoal?: string | null;
  weeklyGradedAnswerTarget?: number | null;
  simulationMode?: SimulationMode;
  canApplySavedFocus?: boolean;
  onApplySavedFocus?: (goal: string) => Promise<boolean>;
  isGeneratingProgressReport?: boolean;
  isMobile?: boolean;
  /** Progress block actions; they reuse the existing recommendation/start paths. */
  onStartSimulation?: () => void;
  onReviewNow?: () => void;
}

const STUDY_MATERIALS = [
  { id: 'civics2008', url: 'https://www.uscis.gov/sites/default/files/document/questions-and-answers/100q.pdf' },
  { id: 'civics2025', url: 'https://www.uscis.gov/citizenship/find-study-materials-and-resources' },
  { id: 'studyGuides', url: 'https://www.uscis.gov/citizenship/find-study-materials-and-resources' },
];

const USCIS_MEDIA = [
  { id: 'education', url: 'https://www.uscis.gov/citizenship/learn-about-citizenship/citizenship-education-resources' },
  { id: 'studyMaterials', url: 'https://www.uscis.gov/citizenship/find-study-materials-and-resources' },
  { id: 'resourceCenter', url: 'https://www.uscis.gov/citizenship' },
];

const LeftPanelIcon = IDENTITY_ICONS['left.panel'];
const PerformanceIcon = IDENTITY_ICONS['left.performance'];
const StudyBankIcon = IDENTITY_ICONS['left.studyBank'];

export function LeftPanel({
  isCollapsed,
  onToggleCollapse,
  liveStats,
  userId,
  sessionId = null,
  testVersion = '2020',
  learningGoal,
  simulationMode = 'standard',
  canApplySavedFocus = false,
  onApplySavedFocus,
  isGeneratingProgressReport = false,
  isMobile = false,
  recommendationPanel = null,
  accountTimezone = 'UTC',
  weeklyGradedAnswerTarget = null,
  onStartSimulation,
  onReviewNow,
}: LeftPanelProps) {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const isRtl = direction === 'rtl';
  const { isOpen, setOpen } = usePanelLayout();
  const helpPerformance = usePanelHelp('performance');
  const helpKnowledgeBank = usePanelHelp('knowledgeBank');
  const reportsOpen = isOpen('left.dailyReports');
  const [reports, setReports] = useState<ProgressReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(Boolean(userId));
  const [reportsNextCursor, setReportsNextCursor] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<ProgressReport | null>(null);
  const [weeklyStats, setWeeklyStats] = useState<LiveSessionStats | null>(null);
  // Today's account-local date, used to label today's report "in progress".
  const todayDate = new Date().toLocaleDateString('en-CA', {
    timeZone: accountTimezone || 'UTC',
  });
  const [savedFocusConfirmationOpen, setSavedFocusConfirmationOpen] = useState(false);
  const [applyingSavedFocus, setApplyingSavedFocus] = useState(false);
  const [savedFocusApplyFailed, setSavedFocusApplyFailed] = useState(false);
  const { evaluation: sessionEvaluation, status: evaluationStatus, updatedAt: evaluationUpdatedAt } =
    useSessionEvaluation(userId, sessionId, testVersion, liveStats);
  const focusConfirmationRef = useFocusTrap(savedFocusConfirmationOpen);
  const masteryLabels: CategoryMasteryLabels = {
    sectionTitle: t('workspace.left.masteryTitle'),
    strong: t('workspace.left.masteryStrong'),
    learning: t('workspace.left.masteryLearning'),
    needsReview: t('workspace.left.masteryNeedsReview'),
    newCategory: t('workspace.left.masteryNew'),
    seen: t('workspace.left.masterySeen'),
    due: t('workspace.left.masteryDue'),
    dueToday: t('workspace.left.masteryDue'),
    buildingEvidence: t('workspace.left.masteryBuildingEvidence'),
    engineOff: t('workspace.left.masteryEngineOff'),
    degraded: t('workspace.left.masteryDegraded'),
    weakest: t('workspace.left.masteryWeakest'),
    showDetails: t('workspace.left.coverageDetailsShow'),
    hideDetails: t('workspace.left.coverageDetailsHide'),
  };

  useEffect(() => {
    if (!selectedReport) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedReport(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReport]);

  useEffect(() => {
    if (!savedFocusConfirmationOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !applyingSavedFocus) {
        setSavedFocusConfirmationOpen(false);
        setSavedFocusApplyFailed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [savedFocusConfirmationOpen, applyingSavedFocus]);

  const confirmSavedFocus = async () => {
    if (!learningGoal?.trim() || !onApplySavedFocus) return;
    setApplyingSavedFocus(true);
    setSavedFocusApplyFailed(false);
    try {
      const applied = await onApplySavedFocus(learningGoal.trim());
      if (applied) setSavedFocusConfirmationOpen(false);
      else setSavedFocusApplyFailed(true);
    } catch (error) {
      logger.error('Could not apply the saved learning focus.', { error: String(error) });
      setSavedFocusApplyFailed(true);
    } finally {
      setApplyingSavedFocus(false);
    }
  };

  const loadMoreReports = useCallback(async () => {
    if (!userId || !reportsNextCursor || reportsLoading) return;
    setReportsLoading(true);
    try {
      const { reports, nextCursor } = await fetchProgressReports(userId, {
        before: reportsNextCursor,
      });
      setReports((prev) => [...prev, ...reports]);
      setReportsNextCursor(nextCursor);
    } catch {
      // Report load failures leave the previous page in place; loading stops.
    } finally {
      setReportsLoading(false);
    }
  }, [userId, reportsNextCursor, reportsLoading]);

  useEffect(() => {
    if (!userId || isGeneratingProgressReport) return;
    let isMounted = true;
    const refreshReports = async () => {
      try {
        const { reports, nextCursor } = await fetchProgressReports(userId);
        if (isMounted) {
          setReports(reports);
          setReportsNextCursor(nextCursor);
        }
      } catch {
        // Report load failures leave the previous page in place; loading stops.
      } finally {
        if (isMounted) setReportsLoading(false);
      }
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) void refreshReports();
    };

    void refreshReports();
    // Refresh every 60s, but pause while the archive is collapsed.
    const refreshTimer = reportsOpen
      ? window.setInterval(() => void refreshReports(), 60_000)
      : undefined;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      isMounted = false;
      if (refreshTimer) window.clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [userId, isGeneratingProgressReport, reportsOpen, t]);

  // Progress (§U-1) reads the same Monday-start account-local week as the
  // server and the latest report's stored facts. Nothing is computed here.
  const progressAvailable = Boolean(recommendationPanel?.reporting);
  useEffect(() => {
    if (!userId || !progressAvailable) return;
    let isMounted = true;
    fetchWeeklyProgressStats(userId, accountTimezone, undefined, testVersion)
      .then((stats) => {
        if (isMounted) setWeeklyStats(stats);
      })
      .catch(() => {
        if (isMounted) setWeeklyStats(null);
      });
    return () => {
      isMounted = false;
    };
  }, [userId, accountTimezone, testVersion, progressAvailable]);

  const todayReport = reports.find((report) => report.date === todayDate) ?? null;

  // Collapsed rail
  if (isCollapsed) {
    return (
      <aside
        className="flex flex-col items-center gap-5 py-4 bg-star-white dark:bg-gray-800 border-r border-immigo-gray-200 dark:border-gray-700 shrink-0 transition-all duration-300"
        style={{ width: '56px' }}
      >
        <button
          onClick={onToggleCollapse}
          className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-immigo-gray-100 text-immigo-gray-600 transition-colors"
          aria-label={t('workspace.left.expand')}
          title={t('workspace.left.expand')}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <div className="flex flex-col items-center gap-4 mt-2">
          <button type="button" onClick={() => { setOpen('left.performance', true); onToggleCollapse(); }} title={t('workspace.left.analytics')} aria-label={t('workspace.left.openAnalytics')} className="p-2 rounded-lg hover:bg-immigo-gray-100 text-art-blue-600">
            <PerformanceIcon className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => { setOpen('left.performance', true); setOpen('left.dailyReports', true); onToggleCollapse(); }} title={t('workspace.left.dailyProgressReports')} aria-label={t('workspace.left.openDailyProgressReports')} className="p-2 rounded-lg hover:bg-immigo-gray-100 text-art-blue-600">
            <FileText className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => { setOpen('left.knowledgeBank', true); setOpen('left.studyBank', true); onToggleCollapse(); }} title={t('workspace.left.studyBank')} aria-label={t('workspace.left.openKnowledgeBank')} className="p-2 rounded-lg hover:bg-immigo-gray-100 text-art-blue-600">
            <StudyBankIcon className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => { setOpen('left.knowledgeBank', true); setOpen('left.officialMedia', true); onToggleCollapse(); }} title={t('workspace.left.officialMedia')} aria-label={t('workspace.left.openMedia')} className="p-2 rounded-lg hover:bg-immigo-gray-100 text-art-blue-600">
            <Video className="w-5 h-5" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="flex flex-col bg-star-white dark:bg-gray-800 border-r border-immigo-gray-200 dark:border-gray-700 overflow-hidden transition-all duration-300"
      style={isMobile
        ? { width: '100%', minWidth: 0, maxWidth: 'none' }
        : { width: '23%', minWidth: 'clamp(200px, 23vw, 420px)', maxWidth: 'none', flexBasis: '23%', flexShrink: 1 }}
    >
      {/* The mobile tab bar already names this workspace, so only desktop keeps the panel title. */}
      {!isMobile && (
        <div className={`flex items-center justify-between px-4 py-3 border-b border-immigo-gray-200 dark:border-gray-700 bg-star-white dark:bg-gray-800 sticky top-0 z-panelHeader ${isRtl ? 'flex-row-reverse' : ''}`}>
          <div className={`flex items-center gap-2 ${isRtl ? 'flex-row-reverse' : 'flex-row'}`}>
            <LeftPanelIcon className="w-4 h-4 text-art-blue-600" aria-hidden="true" />
            <span className="text-sm font-bold text-deep-navy dark:text-gray-100 tracking-tight">{t('workspace.left.title')}</span>
          </div>
          <button
            onClick={onToggleCollapse}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-immigo-gray-100 text-immigo-gray-500 transition-colors"
            aria-label={t('workspace.left.collapse')}
            title={t('workspace.left.collapse')}
          >
            {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      )}

      <div
        data-testid="panel-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3"
      >
        <PanelStack>
        {/* ── Section 1: Performance and Exports ── */}
        <PanelSection
          layoutKey="left.performance"
          title={t('workspace.left.performance')}
          iconKey="left.performance"
          stickyHeader
          help={helpPerformance}
        >
              {/* Today's Analysis */}
              <PanelSubsection layoutKey="left.sessionAnalytics" title={t('workspace.left.analytics')} iconKey="left.sessionAnalytics">

                {evaluationStatus === 'loading' && (
                  <p role="status" className="px-1 py-2 text-[11px] text-immigo-gray-400">{t('workspace.left.analyticsLoading')}</p>
                )}
                {evaluationStatus === 'error' && (
                  <p role="alert" className="px-1 py-2 text-[11px] text-art-red-600">{t('workspace.left.analyticsError')}</p>
                )}
                {evaluationStatus === 'ready' && sessionEvaluation && evaluationUpdatedAt && (
                  <SessionAnalytics
                    evaluation={sessionEvaluation}
                    updatedTime={evaluationUpdatedAt.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' })}
                    labels={{
                      answerAccuracy: t('workspace.left.answerAccuracy'),
                      answerCompleteness: t('workspace.left.responseCompleteness'),
                      englishPractice: t('workspace.left.englishPractice'),
                      readingAloud: t('workspace.left.readingAloud'),
                      writing: t('workspace.left.writing'),
                      notMeasured: t('workspace.left.notMeasured'),
                      attempts: t('workspace.left.attempts'),
                      provisional: t('workspace.left.provisional'),
                      early: t('workspace.left.early'),
                      unclear: t('workspace.left.unclear'),
                      correct: t('workspace.left.barCorrect'),
                      partial: t('workspace.left.barPartial'),
                      incorrect: t('workspace.left.barIncorrect'),
                      englishHint: t('workspace.left.englishPracticeHint'),
                      updated: t('workspace.left.updated'),
                      todayAnswers: t('workspace.left.todayAnswers'),
                    }}
                  />
                )}
              </PanelSubsection>

              {/* Progress (U-1): every block from the server plan plus stored facts. */}
              {recommendationPanel?.reporting && (
                <PanelSubsection
                  layoutKey="left.progress"
                  title={t('workspace.progress.title')}
                  iconKey="left.progress"
                >
                  <ProgressPanel
                    plan={recommendationPanel}
                    facts={todayReport?.report_facts ?? null}
                    weeklyStats={weeklyStats}
                    weeklyTarget={
                      weeklyGradedAnswerTarget ??
                      recommendationPanel.pacing.proposedWeeklyTarget
                    }
                    accountDate={todayDate}
                    accountTimezone={accountTimezone}
                    todayReport={todayReport}
                    onOpenReport={(report) => setSelectedReport(report)}
                    onStartSimulation={() => onStartSimulation?.()}
                    onReviewNow={() => onReviewNow?.()}
                    onOpenCoverage={() => {
                      setOpen('left.questionMastery', true);
                      document
                        .getElementById('question-bank-coverage')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  />
                </PanelSubsection>
              )}

              {/* Question Bank Coverage (D-7): totals preview while collapsed, every focus area when open. */}
              <PanelSubsection
                layoutKey="left.questionMastery"
                title={t('workspace.left.masteryTitle')}
                iconKey="left.questionMastery"
                collapsedPreview={
                  <CategoryMastery
                    categories={recommendationPanel?.categories ?? []}
                    bankTotal={recommendationPanel?.coverage?.poolSize ?? 0}
                    testVersion={testVersion}
                    labels={masteryLabels}
                    engineOff={!recommendationPanel}
                    degraded={recommendationPanel?.degraded ?? false}
                    variant="preview"
                    onExpand={() => setOpen('left.questionMastery', true)}
                  />
                }
              >
                <div id="question-bank-coverage">
                  <CategoryMastery
                    categories={recommendationPanel?.categories ?? []}
                    bankTotal={recommendationPanel?.coverage?.poolSize ?? 0}
                    testVersion={testVersion}
                    labels={masteryLabels}
                    engineOff={!recommendationPanel}
                    degraded={recommendationPanel?.degraded ?? false}
                    variant="full"
                    onCollapse={() => setOpen('left.questionMastery', false)}
                  />
                </div>
              </PanelSubsection>

              {/* Daily Progress Reports archive (B3): cursor-paginated, "in progress" / "Final" labels. */}
              <PanelSubsection layoutKey="left.dailyReports" title={t('workspace.left.dailyProgressReports')} iconKey="left.dailyReports">
                <ReportArchive
                  reports={reports}
                  nextCursor={reportsNextCursor}
                  isLoading={reportsLoading}
                  todayDate={todayDate}
                  onLoadMore={loadMoreReports}
                  onSelectReport={setSelectedReport}
                  labels={{
                    todayInProgress: t('workspace.left.reportsTodayInProgress'),
                    final: t('workspace.left.reportsFinal'),
                    updated: t('workspace.left.updated'),
                    loadMore: t('workspace.left.reportsLoadMore'),
                    empty: t('workspace.left.reportsEmpty'),
                    printSavePdf: t('workspace.left.printSavePdf'),
                  }}
                />
              </PanelSubsection>

              {learningGoal?.trim() && simulationMode !== 'standard' && canApplySavedFocus && onApplySavedFocus && (
                <div className="shrink-0 rounded-lg bg-star-white/70 px-2.5 py-2 text-[11px] dark:bg-gray-700/40">
                  <div className={`flex items-center justify-between gap-2 ${isRtl ? 'flex-row-reverse' : ''}`}>
                    <p className="min-w-0 flex-1 truncate text-immigo-gray-600 dark:text-gray-300" title={learningGoal}>
                      {t('workspace.left.savedFocus')}: {learningGoal}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSavedFocusApplyFailed(false);
                        setSavedFocusConfirmationOpen(true);
                      }}
                      className="text-[10px] font-semibold text-art-blue-700 underline"
                    >
                      {t('workspace.left.applySavedFocus')}
                    </button>
                  </div>
                </div>
              )}
        </PanelSection>

        {/* ── Section 2: USCIS Knowledge Bank ── */}
        <PanelSection layoutKey="left.knowledgeBank" title={t('workspace.left.knowledgeBank')} iconKey="left.knowledgeBank" stickyHeader help={helpKnowledgeBank}>
              {/* Study Bank */}
              <PanelSubsection layoutKey="left.studyBank" title={t('workspace.left.studyBank')} iconKey="left.studyBank">
                <ul className="space-y-1">
                  {STUDY_MATERIALS.map(item => {
                    const material = t(`workspace.left.materials.${item.id}`, { returnObjects: true }) as { title: string; subtitle: string; badge: string };
                    return (
                    <li key={item.id}>
                      <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${material.title} — ${material.subtitle}`} className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-art-blue-50 border border-transparent hover:border-art-blue-100 transition-all group text-start">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-deep-navy truncate group-hover:text-art-blue-700">{material.title}</p>
                          <p className="text-[10px] text-immigo-gray-500 truncate">{material.subtitle}</p>
                        </div>
                        <div className="flex items-center gap-1 ms-2 flex-shrink-0">
                          <span className="text-[9px] font-bold text-art-blue-600 bg-art-blue-50 border border-art-blue-200 rounded px-1 py-0.5">{material.badge}</span>
                          <Download aria-hidden="true" className="w-3 h-3 text-immigo-gray-400 group-hover:text-art-blue-600" />
                        </div>
                      </a>
                    </li>
                    );
                  })}
                </ul>
              </PanelSubsection>

              {/* Official USCIS Media */}
              <PanelSubsection layoutKey="left.officialMedia" title={t('workspace.left.officialMedia')} iconKey="left.officialMedia">
                <ul className="space-y-1">
                  {USCIS_MEDIA.map(item => (
                    <li key={item.id}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-art-blue-50 border border-transparent hover:border-art-blue-100 transition-all group"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-deep-navy truncate group-hover:text-art-blue-700">{t(`workspace.left.media.${item.id}.title`)}</p>
                          <span className="text-[10px] text-immigo-gray-500">{t(`workspace.left.media.${item.id}.type`)}</span>
                        </div>
                        <ExternalLink className="w-3 h-3 text-immigo-gray-400 group-hover:text-art-blue-600 flex-shrink-0 ms-2" />
                      </a>
                    </li>
                  ))}
                </ul>
              </PanelSubsection>
        </PanelSection>
        </PanelStack>
      </div>
      {savedFocusConfirmationOpen && learningGoal?.trim() && (
        <div
          className="fixed inset-0 z-modal flex items-center justify-center bg-deep-navy/50 p-4"
          role="presentation"
          onClick={() => {
            if (!applyingSavedFocus) {
              setSavedFocusConfirmationOpen(false);
              setSavedFocusApplyFailed(false);
            }
          }}
        >
          <section
            ref={focusConfirmationRef}
            tabIndex={-1}
            dir={direction}
            role="dialog"
            aria-modal="true"
            aria-labelledby="saved-focus-confirmation-title"
            aria-describedby="saved-focus-confirmation-description"
            className="w-full max-w-md rounded-xl bg-star-white p-5 shadow-xl outline-none"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="saved-focus-confirmation-title" className="font-bold text-deep-navy">
              {t('workspace.left.weeklyProgress.confirmTitle')}
            </h2>
            <p id="saved-focus-confirmation-description" className="mt-2 text-sm text-immigo-gray-600">
              {t('workspace.left.weeklyProgress.confirmDescription', {
                goal: learningGoal.trim(),
                mode: t(`workspace.left.weeklyProgress.modes.${simulationMode}`),
              })}
            </p>
            {savedFocusApplyFailed && (
              <p className="mt-2 text-sm text-art-red-600" role="alert">
                {t('workspace.left.weeklyProgress.applyFailed')}
              </p>
            )}
            <footer className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                disabled={applyingSavedFocus}
                onClick={() => {
                  setSavedFocusConfirmationOpen(false);
                  setSavedFocusApplyFailed(false);
                }}
                className="rounded-md px-3 py-2 text-sm font-semibold text-immigo-gray-700 hover:bg-immigo-gray-100 disabled:opacity-60"
              >
                {t('workspace.left.weeklyProgress.cancel')}
              </button>
              <button
                type="button"
                disabled={applyingSavedFocus}
                onClick={() => void confirmSavedFocus()}
                className="rounded-md bg-art-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {applyingSavedFocus
                  ? t('workspace.left.weeklyProgress.applying')
                  : t('workspace.left.weeklyProgress.confirmApply')}
              </button>
            </footer>
          </section>
        </div>
      )}
      {selectedReport && (
        <ProgressReportViewer
          report={selectedReport}
          onClose={() => setSelectedReport(null)}
          onPrint={(report) => void printReport(report, i18n.language, direction)}
          isMobile={isMobile}
          isToday={selectedReport.date === todayDate}
          onStartPractice={onStartSimulation ? () => onStartSimulation() : undefined}
        />
      )}
    </aside>
  );
}

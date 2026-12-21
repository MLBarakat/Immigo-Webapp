import type { SessionEvaluation } from '../../services/sessionEvaluationService';
import { useDirection } from '../../hooks/useDirection';
import { SegmentBar } from '../charts/SegmentBar';
import { MetricTile } from './MetricTile';

export interface SessionAnalyticsLabels {
  answerAccuracy: string;
  answerCompleteness: string;
  englishPractice: string;
  readingAloud: string;
  writing: string;
  notMeasured: string;
  attempts: string;
  provisional: string;
  early: string;
  unclear: string;
  englishHint: string;
  updated: string;
  todayAnswers: string;
  correct: string;
  partial: string;
  incorrect: string;
}

function confidenceLabel(attempts: number, labels: SessionAnalyticsLabels): string | undefined {
  if (attempts === 1) return labels.provisional;
  if (attempts >= 2 && attempts <= 3) return labels.early;
  return undefined;
}

export function SessionAnalytics({
  evaluation, labels, updatedTime,
}: {
  evaluation: SessionEvaluation;
  labels: SessionAnalyticsLabels;
  updatedTime: string;
}): JSX.Element {
  const direction = useDirection();
  // Evidence strength is shown as a word (Provisional / Early), never as a raw
  // sample size such as "n = 3".
  const civicsEvidence = (confidence: string | undefined) => confidence ?? '';

  // D-6: today's answers counts every attempt this session, never a bank total.
  const { correct, partial, incorrect } = evaluation.answerCounts;
  const answeredToday = correct + partial + incorrect;

  return (
    <div data-testid="session-analytics" dir={direction} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <MetricTile
          label={labels.answerAccuracy}
          valuePct={evaluation.accuracyPct}
          evidenceLabel={civicsEvidence(confidenceLabel(evaluation.attempts, labels))}
          unavailableLabel={labels.notMeasured}
        />
        <MetricTile
          label={labels.answerCompleteness}
          valuePct={evaluation.completenessPct}
          evidenceLabel={civicsEvidence(confidenceLabel(evaluation.attempts, labels))}
          unavailableLabel={labels.notMeasured}
        />
      </div>

      <section aria-label={labels.todayAnswers} data-testid="today-answers">
        <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
          {labels.todayAnswers}
        </h3>
        {answeredToday === 0 ? (
          <p className="mt-1 text-[11px] text-immigo-gray-500 dark:text-gray-400">
            {labels.notMeasured}
          </p>
        ) : (
          <>
            <SegmentBar
              testId="today-answers-bar"
              ariaLabel={labels.todayAnswers}
              summary={`${correct} ${labels.correct} · ${partial} ${labels.partial} · ${incorrect} ${labels.incorrect}`}
              segments={[
                { key: 'correct', label: labels.correct, count: correct, colorClass: 'text-status-strong' },
                { key: 'partial', label: labels.partial, count: partial, colorClass: 'text-status-learning' },
                { key: 'incorrect', label: labels.incorrect, count: incorrect, colorClass: 'text-status-review' },
              ]}
              legend={false}
            />
            <p className="mt-1 text-[11px] text-immigo-gray-600 dark:text-gray-300">
              {correct} {labels.correct} · {partial} {labels.partial} · {incorrect} {labels.incorrect}
            </p>
          </>
        )}
      </section>

      <section aria-label={labels.englishPractice} className="rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800">
        <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">{labels.englishPractice}</h3>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(['reading', 'writing'] as const).map((section) => {
            const data = evaluation.english[section];
            const confidence = confidenceLabel(data.attempts, labels);
            return (
              <div key={section} className="min-w-0">
                <p className="text-[10px] font-medium text-immigo-gray-500 dark:text-gray-400">
                  {section === 'reading' ? labels.readingAloud : labels.writing}
                </p>
                <p className="mt-0.5 text-sm font-bold leading-tight text-deep-navy dark:text-gray-100">
                  {data.accuracyPct === null ? labels.notMeasured : `${data.accuracyPct}%`}
                </p>
                <p className="mt-0.5 text-[10px] text-immigo-gray-500 dark:text-gray-400">
                  {[confidence, data.uncertain > 0 ? `${data.uncertain} ${labels.unclear}` : undefined]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            );
          })}
        </div>
        {evaluation.english.reading.attempts + evaluation.english.writing.attempts === 0 && (
          <p className="mt-2 text-[10px] text-immigo-gray-500 dark:text-gray-400">{labels.englishHint}</p>
        )}
      </section>

      <p className="text-end text-[10px] text-immigo-gray-400 dark:text-gray-500">
        {labels.updated} {updatedTime}
      </p>
    </div>
  );
}

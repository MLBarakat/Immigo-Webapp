import { getSupabaseClient } from '../supabaseClient';
import { logger } from '../logger';
import type {
  MockExamReviewDecision,
  MockExamReviewDecisionChoice,
} from './apiClient';

export interface InProgressMockExam {
  id: string;
  test_version: '2008' | '2020';
  current_index: number;
  question_ids: string[];
  correct_count: number;
  incorrect_count: number;
  include_english_simulation: boolean;
  english_stage: 'none' | 'reading' | 'writing' | 'complete';
  session_id?: string | null;
  /** Last time the attempt moved; the Resume card reads it as the pause time. */
  updated_at?: string | null;
}

export type MockExamAnswerVerdict = 'correct' | 'partial' | 'incorrect';

function isAnswerVerdict(value: unknown): value is MockExamAnswerVerdict {
  return value === 'correct' || value === 'partial' || value === 'incorrect';
}

export interface RecordMockExamReviewDecisionResult {
  wasCreated: boolean;
  decision: MockExamReviewDecision;
}

function isDecisionChoice(value: unknown): value is MockExamReviewDecisionChoice {
  return value === 'practice'
    || value === 'study'
    || value === 'new_interview'
    || value === 'finish_for_now';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function actionMatchesDecision(action: unknown, choice: MockExamReviewDecisionChoice): boolean {
  if (!isRecord(action) || typeof action.id !== 'string' || typeof action.type !== 'string') return false;
  const params = isRecord(action.params) ? action.params : {};
  if (choice === 'practice') {
    return action.type === 'review_due'
      || (action.type === 'start_mode' && params.mode === 'practice');
  }
  if (choice === 'study') {
    return action.type === 'start_mode' && params.mode === 'study';
  }
  if (choice === 'new_interview') {
    return action.type === 'take_mock_interview' || action.type === 'resume_mock_interview';
  }
  return false;
}

function mapDecision(value: unknown): MockExamReviewDecision | null {
  if (!isRecord(value)) {
    throw new Error('The saved interview decision is incomplete.');
  }
  const choice = value.review_decision;
  const note = value.review_decision_note;
  const decidedAt = value.review_decision_at;
  if (choice === null && note === null && decidedAt === null) {
    return null;
  }
  if (!isDecisionChoice(choice)
    || (note !== null && typeof note !== 'string')
    || typeof decidedAt !== 'string') {
    throw new Error('The saved interview decision is incomplete.');
  }
  return {
    choice,
    note,
    decidedAt,
  };
}

export class MockExamService {
  static async hasUserProceededAfterExam(userId: string, examId: string): Promise<boolean> {
    if (!userId || !examId) return false;
    try {
      const supabase = getSupabaseClient();
      const { data: exam, error: examError } = await supabase
        .from('mock_exams')
        .select('session_id,completed_at')
        .eq('user_id', userId)
        .eq('id', examId)
        .maybeSingle();
      if (examError) throw examError;
      if (!exam?.session_id || !exam.completed_at) return false;

      const { data: message, error: messageError } = await supabase
        .from('messages')
        .select('id')
        .eq('user_id', userId)
        .eq('session_id', exam.session_id)
        .eq('role', 'user')
        .gt('created_at', exam.completed_at)
        .limit(1)
        .maybeSingle();
      if (messageError) throw messageError;
      return message !== null;
    } catch (error) {
      logger.error('Could not check whether the learner continued after the Standard Interview.', undefined, {
        error: String(error),
      });
      throw error;
    }
  }

  static async getLatestInProgress(userId: string): Promise<InProgressMockExam | null> {
    if (!userId) return null;
    try {
      const { data, error } = await getSupabaseClient()
        .from('mock_exams')
        .select('id,test_version,current_index,question_ids,correct_count,incorrect_count,include_english_simulation,english_stage,session_id,updated_at')
        .eq('user_id', userId)
        .eq('status', 'in_progress')
        // A freshly created, zero-answer interview is not resumable: only rows
        // with real progress (a question answered, or any correct/incorrect
        // count) qualify. This prevents the welcome banner and RightPanel from
        // offering "resume" / "start new" to a brand-new user.
        .or('current_index.gt.0,correct_count.gt.0,incorrect_count.gt.0')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as InProgressMockExam | null;
    } catch (error) {
      logger.error('Could not check for an unfinished Standard Interview.', undefined, { error: String(error) });
      throw error;
    }
  }

  /**
   * PR-2 (§3.5): the verdict sequence in ask order, for the Resume card's
   * progress dots. Owner-scoped by RLS; a read failure returns no dots rather
   * than inventing verdicts.
   */
  static async getVerdictSequence(
    userId: string,
    examId: string,
  ): Promise<MockExamAnswerVerdict[]> {
    if (!userId || !examId) return [];
    try {
      const { data, error } = await getSupabaseClient()
        .from('mock_exam_answers')
        .select('verdict')
        .eq('user_id', userId)
        .eq('exam_id', examId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? [])
        .map((row) => row.verdict)
        .filter(isAnswerVerdict);
    } catch (error) {
      logger.error('Could not read the unfinished interview verdict sequence.', undefined, {
        error: String(error),
      });
      return [];
    }
  }

  static async getReviewDecision(
    userId: string,
    examId: string,
  ): Promise<MockExamReviewDecision | null> {
    if (!userId || !examId) return null;
    try {
      const { data, error } = await getSupabaseClient()
        .from('mock_exams')
        .select('review_decision,review_decision_note,review_decision_at')
        .eq('user_id', userId)
        .eq('id', examId)
        .maybeSingle();
      if (error) throw error;
      return data ? mapDecision(data) : null;
    } catch (error) {
      logger.error('Could not load the Standard Interview decision.', undefined, {
        error: String(error),
      });
      throw error;
    }
  }

  static async recordReviewDecision(
    userId: string,
    examId: string,
    choice: MockExamReviewDecisionChoice,
    note: string | null,
  ): Promise<RecordMockExamReviewDecisionResult> {
    const cleanNote = note?.trim() || null;
    const goalChoice = choice === 'practice' || choice === 'study';
    if (!userId || !examId) {
      throw new Error('A signed-in user and completed interview are required.');
    }
    if (goalChoice && (!cleanNote || cleanNote.length > 300)) {
      throw new Error('A learning focus is required for this decision.');
    }
    if (!goalChoice && cleanNote !== null) {
      throw new Error('A learning focus is only valid for a Practice or Study decision.');
    }

    try {
      const { data, error } = await getSupabaseClient().rpc(
        'record_mock_exam_review_decision',
        {
          p_exam_id: examId,
          p_decision: choice,
          p_note: cleanNote ?? '',
        },
      );
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : null;
      if (!isRecord(result) || typeof result.saved !== 'boolean') {
        throw new Error('The interview decision could not be saved.');
      }
      const decision = mapDecision(result);
      if (!decision) {
        throw new Error('The interview decision response was incomplete.');
      }
      return { wasCreated: result.saved, decision };
    } catch (error) {
      logger.error('Could not save the Standard Interview decision.', undefined, {
        error: String(error),
      });
      throw error;
    }
  }

  /**
   * F-17 PR-14a: the review response carries the engine's recommended choice,
   * and the persisted snapshot carries its action ids. Recording here keeps the
   * existing review contract and uses the same owner-scoped RLS boundary as the
   * decision itself. Telemetry is best-effort and never blocks the decision.
   */
  static async recordRecommendationEventForDecision(
    userId: string,
    choice: MockExamReviewDecisionChoice,
    recommendedChoice: MockExamReviewDecisionChoice | undefined,
  ): Promise<{ recorded: boolean }> {
    if (!userId || !recommendedChoice) {
      return { recorded: false };
    }
    try {
      const supabase = getSupabaseClient();
      const { data: snapshot, error: snapshotError } = await supabase
        .from('learner_progress_snapshots')
        .select('id,plan')
        .eq('user_id', userId)
        .eq('trigger', 'mock_exam_complete')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (snapshotError) throw snapshotError;
      if (!snapshot || typeof snapshot.id !== 'string' || !isRecord(snapshot.plan)) {
        return { recorded: false };
      }
      const actions = [
        snapshot.plan.primary,
        ...(Array.isArray(snapshot.plan.secondary) ? snapshot.plan.secondary : []),
      ];
      const action = actions.find(candidate => actionMatchesDecision(candidate, choice));
      if (!action || !isRecord(action) || typeof action.id !== 'string' || typeof action.type !== 'string') {
        return { recorded: false };
      }
      const event = choice === recommendedChoice ? 'accepted' : 'overridden';
      const { error } = await supabase.from('recommendation_events').insert({
        user_id: userId,
        snapshot_id: snapshot.id,
        action_id: action.id,
        action_type: action.type,
        event,
        surface: 'exam_review',
      });
      if (error) throw error;
      return { recorded: true };
    } catch (error) {
      logger.error('Could not record the engine review decision event.', undefined, {
        error: String(error),
      });
      return { recorded: false };
    }
  }
}

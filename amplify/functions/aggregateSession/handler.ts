/// <reference types="node" />

// amplify/functions/aggregateSession/handler.ts
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import type { WebSocketLikeConstructor } from '@supabase/realtime-js';
import bank from '../transcript/civics-bank.2020-128.json';
import bank2008 from '../transcript/civics-bank.2008-100.json';
import {
  buildDailyProgressReport,
  buildEnginePracticeNextSection,
  containsUnverifiedNumericContent,
  stripModelNextSteps,
  DAILY_REPORT_SYSTEM_PROMPT,
  DAILY_REPORT_PROMPT_VERSION,
  getQualitativeReportContext,
} from './reportFormat';
import { buildLocalizedReport, reportCopy, resolveReportLanguage } from './reportCopy';
import {
  bankJourneyFromSnapshots,
  completedSimulations,
  computeReportFacts,
  mondayStart,
  mostMissedFromAnswers,
  strongBaselineByCategory,
  type PlanSnapshotHistoryRow,
} from '../shared/reporting/compute';
import { computePlan } from '../shared/recommendation';
import { buildLearnerSnapshot } from '../shared/recommendation/io/snapshotBuilder';
import { persistPlanSnapshot } from '../shared/recommendation/io/persistence';
import { getEngineMode } from '../shared/recommendation/io/engineMode';
import type { RecommendationDb } from '../shared/recommendation/io/supabase';

const region = process.env.AWS_DEFAULT_REGION || 'us-east-2';
const modelId = process.env.DEFAULT_MODEL_ID || 'us.anthropic.claude-haiku-4-5-20251001-v1:0';
const embeddingModelId = process.env.EMBEDDING_MODEL_ID || 'amazon.titan-embed-text-v2:0';

const bedrockClient = new BedrockRuntimeClient({ region });

let supabaseClient: SupabaseClient | null = null;

const bankItems = (bank as { items: Array<{ id: string; question: string }> }).items;
const bank2008Items = (bank2008 as { items: Array<{ id: string; question: string }> }).items;
const bankById = new Map([
  ...bankItems.map((i) => [`2020:${i.id}`, i] as const),
  ...bank2008Items.map((i) => [`2008:${i.id}`, i] as const),
]);

const LambdaUnsupportedRealtimeTransport: WebSocketLikeConstructor = class {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readonly readyState = 3;
  readonly url: string;
  readonly protocol = '';
  readonly bufferedAmount = 0;

  binaryType?: string;
  onopen: ((this: unknown, ev: Event) => unknown) | null = null;
  onmessage: ((this: unknown, ev: MessageEvent) => unknown) | null = null;
  onclose: ((this: unknown, ev: CloseEvent) => unknown) | null = null;
  onerror: ((this: unknown, ev: Event) => unknown) | null = null;

  constructor(address: string | URL, _subprotocols?: string | string[]) {
    this.url = address.toString();
  }

  close(): void { }

  send(_data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
    throw new Error('Supabase Realtime is not available in the Lambda runtime.');
  }

  addEventListener(_type: string, _listener: EventListener): void { }

  removeEventListener(_type: string, _listener: EventListener): void { }
};

interface RequestBody {
  sessionId?: string;
  /** PR-2 (I-2, S-13): why this report is being written. */
  reason?: 'activity_started' | 'activity_ended' | 'viewed';
}

interface BedrockResponseShape {
  content?: Array<{ type: 'text'; text: string }>;
}

function getCaseInsensitiveHeader(headers: Record<string, string | undefined>, targetKey: string): string | undefined {
  const normalizedTarget = targetKey.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === normalizedTarget) {
      return headers[keys[i]];
    }
  }
  return undefined;
}

function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) {
    return supabaseClient;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase runtime configuration is missing. Configure SUPABASE_URL and SUPABASE_ANON_KEY for the Amplify backend environment.');
  }

  supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    realtime: {
      transport: LambdaUnsupportedRealtimeTransport,
    },
  });
  return supabaseClient;
}

async function getTitanEmbedding(text: string): Promise<number[] | null> {
  try {
    const command = new InvokeModelCommand({
      modelId: embeddingModelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputText: text,
        dimensions: 1024,
        normalize: true
      })
    });
    const response = await bedrockClient.send(command);
    const bodyStr = Buffer.from(response.body).toString('utf-8');
    const parsed = JSON.parse(bodyStr);
    return parsed.embedding || null;
  } catch (err) {
    console.error('[Aggregator-Embedding] Error generating Titan v2 embedding:', err);
    return null;
  }
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const traceId = getCaseInsensitiveHeader(event.headers || {}, 'x-correlation-trace-id') || `agg-trace-${Date.now()}`;

  const responseHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-API-Key,x-correlation-trace-id',
    'x-correlation-trace-id': traceId
  };

  try {
    // 0. JWT Authentication Guard
    const authHeader = getCaseInsensitiveHeader(event.headers || {}, 'authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        statusCode: 401,
        headers: responseHeaders,
        body: JSON.stringify({ error: 'Unauthorized: Missing token.' })
      };
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const supabase = getSupabaseClient();
    const { data: userData, error: authError } = await supabase.auth.getUser(token);

    if (authError || !userData?.user) {
      return {
        statusCode: 401,
        headers: responseHeaders,
        body: JSON.stringify({ error: 'Unauthorized: Invalid token.' })
      };
    }

    const userId = userData.user.id;

    if (!event.body) {
      return {
        statusCode: 400,
        headers: responseHeaders,
        body: JSON.stringify({ error: 'Missing request body.' })
      };
    }

    let parsedBody: RequestBody;
    try {
      parsedBody = JSON.parse(event.body) as RequestBody;
    } catch {
      return {
        statusCode: 400,
        headers: responseHeaders,
        body: JSON.stringify({ error: 'Invalid JSON body.' })
      };
    }

    const sessionId = parsedBody.sessionId;
    if (!sessionId || typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)) {
      return {
        statusCode: 400,
        headers: responseHeaders,
        body: JSON.stringify({ error: 'Payload Exception: Invalid or malformed sessionId.' })
      };
    }
    const reason = parsedBody.reason === 'activity_started'
      || parsedBody.reason === 'viewed'
      || parsedBody.reason === 'activity_ended'
      ? parsedBody.reason
      : 'activity_ended';

    console.log(`[Aggregator-Execution] [${traceId}] Processing session aggregation for session: ${sessionId}, user: ${userId}`);

    const db = createClient(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL!,
      process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false }, realtime: { transport: LambdaUnsupportedRealtimeTransport } }
    );
    const { data: sessionRow } = await db.from('sessions').select('local_date').eq('id', sessionId).eq('user_id', userId).maybeSingle();
    const today = sessionRow?.local_date ?? new Date().toISOString().split('T')[0];

    // The local-date session row is the source of truth for today's accumulated
    // conversation across devices and across all three learning modes.
    const { data: sessionMessages, error: msgError } = await db
      .from('messages')
      .select('role, content, created_at')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (msgError) {
      throw new Error(`Failed to load session messages: ${msgError.message}`);
    }

    const sessionTranscript = (sessionMessages ?? [])
      .map(m => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    // 2. Fetch the previous day's report for context, not today's report that
    // this invocation is about to replace.
    let previousReportMarkdown = 'No previous progress report recorded.';

    const { data: latestReport } = await db
      .from('daily_progress_reports')
      .select('report_markdown')
      .eq('user_id', userId)
      .lt('date', today)
      .order('date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestReport?.report_markdown) {
      previousReportMarkdown = latestReport.report_markdown;
    }

    // 2b. Fetch authoritative per-answer verdicts for this account-local session.
    const { data: gradedRows, error: gradedErr } = await db
      .from('graded_answers')
      .select('item_id, verdict, created_at, simulation_mode, test_version, attempt_number, used_hint, reasked')
      .eq('user_id', userId)
      .eq('session_id', sessionId);

    if (gradedErr) {
      console.warn(`[Aggregator-Grade] [${traceId}] graded_answers query error: ${gradedErr.message}`);
    }

    const graded = (gradedRows ?? []) as Array<{
      item_id: string;
      verdict: string;
      simulation_mode?: string;
      test_version?: string;
      attempt_number?: number | null;
      used_hint?: boolean | null;
      reasked?: boolean | null;
      created_at?: string;
    }>;

    // PR-2 (I-2): opening or downloading today's report mid-activity refreshes
    // only when an answer was committed after the stored report. Otherwise the
    // stored report is returned untouched and no model call is made.
    const { data: storedReport } = await db
      .from('daily_progress_reports')
      .select('report_markdown,updated_at')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();
    const newestAnswerAt = graded.reduce<string | null>((latest, row) => {
      if (typeof row.created_at !== 'string') return latest;
      return latest === null || row.created_at > latest ? row.created_at : latest;
    }, null);
    // F-12: the first activity of the day writes a facts-only report. The
    // once-a-day marker lives here: when today's report already exists, a
    // later start (on any device) returns it instead of writing a second one.
    if (reason === 'activity_started' && storedReport?.report_markdown) {
      console.log(`[Aggregator-Execution] [${traceId}] Today's report already exists; skipping the start-of-day report.`);
      return {
        statusCode: 200,
        headers: responseHeaders,
        body: JSON.stringify({ success: true, date: today, reportMarkdown: storedReport.report_markdown })
      };
    }
    if ((reason === 'viewed' || reason === 'activity_ended') && storedReport?.report_markdown) {
      const reportUpdatedAt = typeof storedReport.updated_at === 'string' ? storedReport.updated_at : null;
      const hasNewAnswers = newestAnswerAt !== null
        && (reportUpdatedAt === null || newestAnswerAt > reportUpdatedAt);
      if (!hasNewAnswers) {
        console.log(`[Aggregator-Execution] [${traceId}] Stored report is current; returning it without regeneration.`);
        return {
          statusCode: 200,
          headers: responseHeaders,
          body: JSON.stringify({ success: true, date: today, reportMarkdown: storedReport.report_markdown })
        };
      }
    }

    // An unfinished interview is a fact for today's report, never a result.
    const { data: openExam } = await db
      .from('mock_exams')
      .select('current_index,test_version')
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const simulationInProgress = openExam
      ? {
        answered: typeof openExam.current_index === 'number' ? openExam.current_index : 0,
        testVersion: openExam.test_version === '2008' ? '2008' as const : '2020' as const,
      }
      : null;

    const { data: openActivity } = await db
      .from('learning_activities')
      .select('mode')
      .eq('user_id', userId)
      .is('ended_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const todayMode = typeof openActivity?.mode === 'string' ? openActivity.mode : 'learning';

    const answered = graded.length;
    const correct = graded.filter((g) => g.verdict === 'correct').length;
    const partial = graded.filter((g) => g.verdict === 'partial').length;
    const incorrect = graded.filter((g) => g.verdict === 'incorrect').length;
    const accuracyPct = answered > 0 ? Math.round((correct / answered) * 100) : 0;

    const missed = graded
      .filter((g) => g.verdict !== 'correct')
      .map((g) => {
        const version = g.test_version === '2008' ? '2008' : '2020';
        return `  * (${version}:${g.item_id}) ${bankById.get(`${version}:${g.item_id}`)?.question ?? g.item_id}`;
      });

    const modeBreakdown = [...new Set(graded.map((g) => g.simulation_mode ?? 'standard'))].map((mode) => {
      const rows = graded.filter((g) => (g.simulation_mode ?? 'standard') === mode);
      const modeCorrect = rows.filter((g) => g.verdict === 'correct').length;
      return `- ${mode}: ${modeCorrect}/${rows.length} correct (${Math.round(modeCorrect * 100 / rows.length)}%)`;
    });

    console.log(`[Aggregator-Grade] [${traceId}] answered=${answered} correct=${correct} partial=${partial} incorrect=${incorrect} accuracy=${accuracyPct}%`);

    const recommendationDb = db as unknown as RecommendationDb;
    const { data: settingsRow } = await db
      .from('user_settings')
      .select('language')
      .eq('user_id', userId)
      .maybeSingle();
    const language = resolveReportLanguage(settingsRow?.language);

    // The snapshot and plan are needed for facts even when the engine is off;
    // only the persisted snapshot and next-step section are engine-owned.
    let engineNextSection: string | undefined;
    let snapshot: Awaited<ReturnType<typeof buildLearnerSnapshot>> | null = null;
    let plan: ReturnType<typeof computePlan> | null = null;
    try {
      snapshot = await buildLearnerSnapshot(recommendationDb, userId, new Date().toISOString(), {
        trigger: 'session_end',
      });
      plan = computePlan(snapshot);
      if (getEngineMode() === 'on') {
        engineNextSection = buildEnginePracticeNextSection(plan);
        await persistPlanSnapshot(
          recommendationDb,
          userId,
          plan,
          'session_end',
          snapshot.accountTimezone,
        );
      }
    } catch (error) {
      console.warn(`[Aggregator-Engine] [${traceId}] Next-step facts unavailable; report continues without them.`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // Recorded history for the facts block: the last 14 local days and the
    // last four Monday-start weeks. Missing rows are zeros, never estimates.
    const fourteenStart = new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 13 * 86400000).toISOString().slice(0, 10);
    const fourWeeksStart = new Date(new Date(`${mondayStart(today)}T00:00:00.000Z`).getTime() - 21 * 86400000).toISOString().slice(0, 10);
    const { data: recentSessions } = await db
      .from('sessions')
      .select('id, local_date')
      .eq('user_id', userId)
      .gte('local_date', fourWeeksStart)
      .lte('local_date', today);
    const recentSessionRows = Array.isArray(recentSessions) ? recentSessions : [];
    const recentSessionIds = recentSessionRows.map((row) => row.id);
    const { data: recentGraded } = recentSessionIds.length > 0
      ? await db
        .from('graded_answers')
        .select('session_id, verdict')
        .eq('user_id', userId)
        .in('session_id', recentSessionIds)
      : { data: [] as Array<{ session_id: string; verdict: string }> };
    const sessionDateById = new Map(recentSessionRows.map((row) => [row.id, row.local_date]));
    const byDate = new Map<string, { correct: number; partial: number; incorrect: number }>();
    const byWeek = new Map<string, number>();
    for (const row of recentGraded ?? []) {
      const date = sessionDateById.get(row.session_id);
      if (!date) continue;
      const bucket = byDate.get(date) ?? { correct: 0, partial: 0, incorrect: 0 };
      if (row.verdict === 'correct') bucket.correct += 1;
      else if (row.verdict === 'partial') bucket.partial += 1;
      else bucket.incorrect += 1;
      byDate.set(date, bucket);
      const weekStart = mondayStart(date);
      byWeek.set(weekStart, (byWeek.get(weekStart) ?? 0) + 1);
    }
    const last14Days = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(new Date(`${fourteenStart}T00:00:00.000Z`).getTime() + index * 86400000).toISOString().slice(0, 10);
      return { date, ...(byDate.get(date) ?? { correct: 0, partial: 0, incorrect: 0 }) };
    });
    const weeklyAnswers = Array.from({ length: 4 }, (_, index) => {
      const weekStart = new Date(new Date(`${mondayStart(today)}T00:00:00.000Z`).getTime() - (3 - index) * 7 * 86400000).toISOString().slice(0, 10);
      return { weekStart, answered: byWeek.get(weekStart) ?? 0 };
    });

    // Bank journey and the seven-day baseline come from stored plan snapshots
    // of the same test version. Missing rows are omitted, never interpolated.
    let bankJourney: ReturnType<typeof bankJourneyFromSnapshots> = [];
    let baselineStrongByCategory: ReturnType<typeof strongBaselineByCategory> = null;
    let mostMissed: ReturnType<typeof mostMissedFromAnswers> = [];
    if (snapshot && plan) {
      try {
        const testVersion = plan.examFormat.testVersion;
        const historyStart = new Date(
          new Date(`${mondayStart(today)}T00:00:00.000Z`).getTime() - 7 * 7 * 86400000,
        ).toISOString();
        const { data: historyRows } = await db
          .from('learner_progress_snapshots')
          .select('created_at,plan')
          .eq('user_id', userId)
          .eq('test_version', testVersion)
          .gte('created_at', historyStart)
          .order('created_at', { ascending: true });
        const history: PlanSnapshotHistoryRow[] = (Array.isArray(historyRows) ? historyRows : [])
          .flatMap((row) => (
            typeof row?.created_at === 'string' && row.created_at.length > 0
              ? [{ createdAt: row.created_at, plan: row.plan }]
              : []
          ));
        bankJourney = bankJourneyFromSnapshots(history, plan, today, snapshot.accountTimezone);

        const baselineCutoff = new Date(Date.now() - 7 * 86400000).toISOString();
        const { data: baselineRow } = await db
          .from('learner_progress_snapshots')
          .select('created_at,plan')
          .eq('user_id', userId)
          .eq('test_version', testVersion)
          .lte('created_at', baselineCutoff)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const baseline = baselineRow && typeof baselineRow.created_at === 'string'
          ? { createdAt: baselineRow.created_at, plan: baselineRow.plan }
          : null;
        baselineStrongByCategory = strongBaselineByCategory(baseline);

        const recentExams = completedSimulations(snapshot, plan).slice(-5);
        if (recentExams.length >= 2) {
          const { data: answerRows } = await db
            .from('mock_exam_answers')
            .select('item_id,verdict')
            .eq('user_id', userId)
            .in('exam_id', recentExams.map((exam) => exam.id));
          const answers = (Array.isArray(answerRows) ? answerRows : []).flatMap((row) => (
            typeof row?.item_id === 'string' && typeof row.verdict === 'string'
              ? [{ itemId: row.item_id, verdict: row.verdict }]
              : []
          ));
          mostMissed = mostMissedFromAnswers(answers, plan);
        }
      } catch (error) {
        console.warn(`[Aggregator-Facts] [${traceId}] Snapshot history unavailable; facts continue without it.`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const facts = snapshot && plan
      ? computeReportFacts({
        snapshot,
        plan,
        language,
        generatedAt: new Date().toISOString(),
        accountDate: today,
        timezone: snapshot.accountTimezone,
        engineMode: getEngineMode() === 'on' ? 'on' : 'off',
        today: {
          answered,
          correct,
          partial,
          incorrect,
          byMode: [...new Set(graded.map((g) => g.simulation_mode ?? 'standard'))].map((mode) => {
            const rows = graded.filter((g) => (g.simulation_mode ?? 'standard') === mode);
            return {
              mode: mode === 'practice' || mode === 'study' ? mode : 'standard' as const,
              answered: rows.length,
              correct: rows.filter((g) => g.verdict === 'correct').length,
            };
          }),
          firstTry: graded.some((g) => g.attempt_number !== null && g.attempt_number !== undefined)
            ? {
              eligible: graded.filter((g) => g.attempt_number !== null && g.attempt_number !== undefined).length,
              clean: graded.filter((g) => g.attempt_number === 1 && g.used_hint === false && g.reasked !== true).length,
            }
            : null,
        },
        last14Days,
        weeklyAnswers,
        bankJourney,
        baselineStrongByCategory,
        mostMissed,
        simulationInProgress,
      })
      : null;

    // PR-2 (I-2): with zero graded answers today the report is facts only. No
    // qualitative model call and no embedding — both would be Bedrock calls.
    const copy = reportCopy(language);
    let qualitative = '';
    if (graded.length === 0) {
      qualitative = copy.factsOnly(todayMode);
    } else {
    const previousQualitativeContext = getQualitativeReportContext(previousReportMarkdown);

    const bedrockEvaluationPayload = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 800,
      temperature: 0.3,
      system: DAILY_REPORT_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Previous qualitative report context:\n${previousQualitativeContext || 'No previous qualitative notes are available.'}\n\nToday's Conversation Transcript:\n${sessionTranscript}\n\nPlease write qualitative observations for the account-local calendar date ${today}. ${reportCopy(language).languageInstruction} Do not repeat scores, ratings, percentages, counts, or category breakdowns; the server adds recorded results separately.`
            }
          ]
        }
      ]
    };

    const bedrockCommand = new InvokeModelCommand({
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(bedrockEvaluationPayload)
    });

    console.log(`[Aggregator-Model] [${traceId}] model=${modelId} promptVersion=${DAILY_REPORT_PROMPT_VERSION}`);
    const bedrockResponse = await bedrockClient.send(bedrockCommand);
    const bodyString = Buffer.from(bedrockResponse.body).toString('utf-8');
    const parsedData = JSON.parse(bodyString) as BedrockResponseShape;
    const rawReportMarkdown = parsedData.content?.[0]?.text?.trim() || '';

    qualitative = stripModelNextSteps(rawReportMarkdown).trim();
    if (!qualitative) {
      throw new Error('Evaluation Exception: Bedrock returned empty report text.');
    }
    if (containsUnverifiedNumericContent(qualitative)) {
      throw new Error('Evaluation Exception: Bedrock returned unverified numeric content.');
    }
    }

    let reportMarkdown = facts
      ? buildLocalizedReport({
        qualitativeMarkdown: qualitative,
        facts,
        language,
        nextSection: engineNextSection,
        missedQuestions: missed,
      })
      : buildDailyProgressReport(
        qualitative,
        {
          answered,
          correct,
          partial,
          incorrect,
          accuracyPct,
          modeBreakdown,
          missedQuestions: missed,
        },
        engineNextSection,
      );

    if (simulationInProgress) {
      reportMarkdown += `\n\n## ${copy.inProgress}\n- ${copy.inProgressLine(simulationInProgress.answered, simulationInProgress.testVersion)}`;
    }

    console.log(`[Aggregator-Execution] Generated progress report (${reportMarkdown.length} chars)`);

    // 4. Generate Embedding Vector using Titan v2. Facts-only reports skip it:
    // the lifecycle requirement is no Bedrock call before the first answer.
    const embeddingVector = graded.length === 0 ? null : await getTitanEmbedding(reportMarkdown);

    // 5. UPSERT into daily_progress_reports (on conflict user_id, date)
    const { error: upsertError } = await db
      .from('daily_progress_reports')
      .upsert(
        {
          user_id: userId,
          date: today,
          report_markdown: reportMarkdown,
          report_facts: facts,
          embedding: embeddingVector,
        },
        { onConflict: 'user_id,date' }
      );

    if (upsertError) {
      console.error(`[Aggregator-Execution] UPSERT error: ${upsertError.message}`);
      throw new Error(`Failed to upsert progress report: ${upsertError.message}`);
    }

    console.log(`[Aggregator-Execution] Successfully upserted daily progress report for date ${today}, user ${userId}`);

    return {
      statusCode: 200,
      headers: responseHeaders,
      body: JSON.stringify({ success: true, date: today, reportMarkdown })
    };

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unhandled exception in aggregator Lambda.';
    console.error(`[Aggregator-Exception] [${traceId}] Failure: ${message}`);

    return {
      statusCode: 500,
      headers: responseHeaders,
      body: JSON.stringify({ error: `Aggregator Failure: ${message}`, traceId })
    };
  }
};

// Standalone CLI: prints the engine expectation for one user as JSON.
// Runs under tsx so JSON imports in the engine modules load natively.
import { buildLearnerSnapshot } from '../../../amplify/functions/shared/recommendation/io/snapshotBuilder';
import { computePlan, selectNextItem } from '../../../amplify/functions/shared/recommendation/index';
import { computeComeBack, computeSetPlan } from '../../../amplify/functions/shared/recommendation/setSize';
import { buildSetPlanInput, setPlanView } from '../../../amplify/functions/transcript/turn/set-size';
import type {
  ItemQueueEntry,
  RecommendationPlan,
} from '../../../amplify/functions/shared/recommendation/types';
import { FROZEN_NOW_ISO, getEngineDb } from './seedPersona';

async function main(): Promise<void> {
  const userId = process.argv[2];
  if (!userId) throw new Error('usage: engineExpectationCli <userId>');
  const snapshot = await buildLearnerSnapshot(getEngineDb(), userId, FROZEN_NOW_ISO, {
    trigger: 'daily_first_open',
  });
  const plan = computePlan(snapshot);
  const focus = plan.sessionPlan.focus;
  const asked: string[] = [];
  const queue: ItemQueueEntry[] = [];
  const maxQueue = Math.max(plan.examFormat.questionsAsked, 10);
  for (let index = 0; index < maxQueue; index += 1) {
    const picked = selectNextItem({
      plan,
      mode: 'practice',
      focus,
      askedThisSessionIds: asked,
      seed: `ui-smoke-${userId}`,
    });
    if (!picked) break;
    asked.push(picked.itemId);
    queue.push({ itemId: picked.itemId, bucket: picked.bucket, priority: index });
  }
  const planWithQueue: RecommendationPlan = { ...plan, itemQueue: queue };
  const input = buildSetPlanInput(snapshot, planWithQueue, 'practice');
  const setPlan = computeSetPlan(input);
  const view = setPlanView(setPlan);
  const studyInput = buildSetPlanInput(snapshot, planWithQueue, 'study');
  const studyPlan = computeSetPlan(studyInput);
  const studyView = setPlanView(studyPlan);
  const comeBack = computeComeBack(
    Object.values(plan.items ?? {}).map((item) => ({ dueAt: item.dueAt })),
    FROZEN_NOW_ISO,
    snapshot.accountTimezone,
  );
  const result = {
    plan,
    snapshotId: `ui-smoke-${userId.slice(0, 8)}`,
    practiceSetPlan: view
      ? {
        size: view.size,
        kind: view.kind,
        estMinutes: view.estMinutes,
        reasons: view.reasons,
        finishFirst: setPlan.finishFirst === true,
      }
      : null,
    studySetPlan: studyView
      ? {
        size: studyView.size,
        kind: studyView.kind,
        estMinutes: studyView.estMinutes,
        reasons: studyView.reasons,
        finishFirst: studyPlan.finishFirst === true,
      }
      : null,
    practiceAnsweredToday: input.answeredToday,
    practiceDailyTarget: input.dailyTarget,
    comeBack: comeBack ?? null,
  };
  process.stdout.write(`__UI_EXPECTATION__${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.stack ?? error.message : error));
  process.exit(1);
});

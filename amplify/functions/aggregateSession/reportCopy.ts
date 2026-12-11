// F-08 PR-2: every deterministic report heading and line, in four locales.
// The model writes only the qualitative summary; all numbers come from facts.

import type { ReportFactsV1, ReportLanguage } from '../shared/reporting/types';

interface ReportCopy {
  today: string;
  answered: string;
  correct: string;
  partial: string;
  incorrect: string;
  byMode: string;
  review: string;
  dueNow: string;
  reviewAgain: string;
  next7: string;
  weeklyGoal: string;
  goalLine: (answered: number, target: number) => string;
  goalReached: (answered: number) => string;
  goalNone: string;
  simulations: string;
  simulationLine: (correct: number, asked: number, passMark: number) => string;
  mostMissed: string;
  firstTry: string;
  firstTryLine: (clean: number, eligible: number) => string;
  firstTryThin: (eligible: number) => string;
  next: string;
  missed: string;
  disclaimer: string;
  languageInstruction: string;
  /** PR-2 (I-2): deterministic copy when the day has no answers yet. */
  factsOnly: (mode: string) => string;
  inProgress: string;
  inProgressLine: (answered: number, version: string) => string;
}

const COPY: Record<ReportLanguage, ReportCopy> = {
  'en-US': {
    today: "Today's results",
    answered: 'Questions answered',
    correct: 'Correct',
    partial: 'Partial',
    incorrect: 'Incorrect',
    byMode: 'By mode',
    review: 'Review health',
    dueNow: 'Due for review now',
    reviewAgain: 'Need review again',
    next7: 'Scheduled in the next 7 days',
    weeklyGoal: 'Weekly Learning Goal',
    goalLine: (answered, target) => `${answered} of ${target} answers this week.`,
    goalReached: (answered) => `Goal reached this week: ${answered} answers.`,
    goalNone: 'No weekly target is set yet.',
    simulations: 'Interview Simulations',
    simulationLine: (correct, asked, passMark) => `${correct} of ${asked} correct · pass mark ${passMark}.`,
    mostMissed: 'Most missed in simulations',
    firstTry: 'First try on your own',
    firstTryLine: (clean, eligible) => `${clean} of ${eligible} first tries were clean.`,
    firstTryThin: (eligible) => `Not measured yet: ${eligible} of 10 eligible answers.`,
    next: 'What to practice next',
    missed: 'Missed or partial questions',
    disclaimer: '*Disclaimer: ImmiGO is an independent educational study aid and is not affiliated with or endorsed by USCIS or the U.S. Government. ImmiGO does not provide legal advice, immigration counsel, or statutory eligibility evaluations. Official civics study materials are available at uscis.gov.*',
    languageInstruction: 'Write the qualitative summary in English (en-US).',
    factsOnly: (mode) => `Today's ${mode} activity has started. No questions have been answered yet, so this report records facts only.`,
    inProgress: 'Interview Simulation in progress',
    inProgressLine: (answered, version) => `In progress: ${answered} answered on the ${version} test. No result yet.`,
  },
  'es-ES': {
    today: 'Resultados de hoy',
    answered: 'Preguntas respondidas',
    correct: 'Correctas',
    partial: 'Parciales',
    incorrect: 'Incorrectas',
    byMode: 'Por modo',
    review: 'Estado del repaso',
    dueNow: 'Pendientes de repaso ahora',
    reviewAgain: 'Necesitan repaso de nuevo',
    next7: 'Programadas para los próximos 7 días',
    weeklyGoal: 'Objetivo semanal de aprendizaje',
    goalLine: (answered, target) => `${answered} de ${target} respuestas esta semana.`,
    goalReached: (answered) => `Objetivo alcanzado esta semana: ${answered} respuestas.`,
    goalNone: 'Todavía no hay un objetivo semanal.',
    simulations: 'Simulaciones de entrevista',
    simulationLine: (correct, asked, passMark) => `${correct} de ${asked} correctas · nota de aprobado ${passMark}.`,
    mostMissed: 'Más falladas en las simulaciones',
    firstTry: 'Primer intento por tu cuenta',
    firstTryLine: (clean, eligible) => `${clean} de ${eligible} primeros intentos fueron limpios.`,
    firstTryThin: (eligible) => `Aún no medido: ${eligible} de 10 respuestas válidas.`,
    next: 'Qué practicar después',
    missed: 'Preguntas falladas o parciales',
    disclaimer: '*Aviso: ImmiGO es una ayuda de estudio educativa independiente y no está afiliada ni respaldada por USCIS ni por el Gobierno de EE. UU. ImmiGO no ofrece asesoramiento legal, representación migratoria ni evaluaciones de elegibilidad. Los materiales oficiales de estudio están en uscis.gov.*',
    languageInstruction: 'Escribe el resumen cualitativo en español (es-ES).',
    factsOnly: (mode) => `La actividad de ${mode} de hoy ha comenzado. Aún no se ha respondido ninguna pregunta, así que este informe solo registra hechos.`,
    inProgress: 'Simulación de entrevista en curso',
    inProgressLine: (answered, version) => `En curso: ${answered} respondidas en la prueba de ${version}. Aún no hay resultado.`,
  },
  'fr-FR': {
    today: 'Résultats du jour',
    answered: 'Questions répondues',
    correct: 'Correctes',
    partial: 'Partielles',
    incorrect: 'Incorrectes',
    byMode: 'Par mode',
    review: 'État des révisions',
    dueNow: 'À réviser maintenant',
    reviewAgain: 'À revoir à nouveau',
    next7: 'Prévues dans les 7 prochains jours',
    weeklyGoal: "Objectif d'apprentissage hebdomadaire",
    goalLine: (answered, target) => `${answered} réponses sur ${target} cette semaine.`,
    goalReached: (answered) => `Objectif atteint cette semaine : ${answered} réponses.`,
    goalNone: "Aucun objectif hebdomadaire n'est encore défini.",
    simulations: "Simulations d'entretien",
    simulationLine: (correct, asked, passMark) => `${correct} sur ${asked} correctes · seuil de réussite ${passMark}.`,
    mostMissed: 'Les plus manquées en simulation',
    firstTry: 'Premier essai seul',
    firstTryLine: (clean, eligible) => `${clean} premiers essais sur ${eligible} étaient propres.`,
    firstTryThin: (eligible) => `Pas encore mesuré : ${eligible} réponses éligibles sur 10.`,
    next: 'À travailler ensuite',
    missed: 'Questions manquées ou partielles',
    disclaimer: "*Avis : ImmiGO est une aide pédagogique indépendante, sans affiliation ni approbation de l'USCIS ou du gouvernement américain. ImmiGO ne fournit pas de conseil juridique, d'accompagnement en immigration ni d'évaluation d'éligibilité. Les supports officiels sont disponibles sur uscis.gov.*",
    languageInstruction: 'Rédige le résumé qualitatif en français (fr-FR).',
    factsOnly: (mode) => `L'activité ${mode} d'aujourd'hui a commencé. Aucune question n'a encore de réponse : ce rapport ne consigne donc que des faits.`,
    inProgress: "Simulation d'entretien en cours",
    inProgressLine: (answered, version) => `En cours : ${answered} réponses au test ${version}. Pas encore de résultat.`,
  },
  'ar-SA': {
    today: 'نتائج اليوم',
    answered: 'الأسئلة المجابة',
    correct: 'صحيحة',
    partial: 'جزئية',
    incorrect: 'خاطئة',
    byMode: 'حسب الوضع',
    review: 'حالة المراجعة',
    dueNow: 'مستحقة للمراجعة الآن',
    reviewAgain: 'تحتاج مراجعة مرة أخرى',
    next7: 'مجدولة خلال الأيام السبعة القادمة',
    weeklyGoal: 'هدف التعلم الأسبوعي',
    goalLine: (answered, target) => `${answered} من ${target} إجابة هذا الأسبوع.`,
    goalReached: (answered) => `تم بلوغ الهدف هذا الأسبوع: ${answered} إجابة.`,
    goalNone: 'لم يتم تعيين هدف أسبوعي بعد.',
    simulations: 'محاكاة المقابلة',
    simulationLine: (correct, asked, passMark) => `${correct} من ${asked} صحيحة · درجة النجاح ${passMark}.`,
    mostMissed: 'الأكثر خطأً في المحاكاة',
    firstTry: 'المحاولة الأولى بنفسك',
    firstTryLine: (clean, eligible) => `${clean} من ${eligible} محاولات أولى كانت نظيفة.`,
    firstTryThin: (eligible) => `لم يُقس بعد: ${eligible} من 10 إجابات مؤهلة.`,
    next: 'ما يجب التدرب عليه بعد ذلك',
    missed: 'أسئلة خاطئة أو جزئية',
    disclaimer: '*إخلاء مسؤولية: ImmiGO أداة تعليمية مستقلة ولا تتبع USCIS أو الحكومة الأمريكية ولا تحظى بتأييدها. لا تقدم ImmiGO مشورة قانونية أو تمثيلاً في الهجرة أو تقييماً للأهلية. المواد الرسمية متاحة على uscis.gov.*',
    languageInstruction: 'اكتب الملخص النوعي باللغة العربية (ar-SA).',
    factsOnly: (mode) => `بدأ نشاط ${mode} اليوم. لم تتم الإجابة عن أي سؤال بعد، لذا يسجّل هذا التقرير الوقائع فقط.`,
    inProgress: 'محاكاة المقابلة قيد التقدم',
    inProgressLine: (answered, version) => `قيد التقدم: ${answered} إجابة في اختبار ${version}. لا توجد نتيجة بعد.`,
  },
};

export function reportCopy(language: ReportLanguage): ReportCopy {
  return COPY[language];
}

export function resolveReportLanguage(value: unknown): ReportLanguage {
  return value === 'es-ES' || value === 'fr-FR' || value === 'ar-SA' ? value : 'en-US';
}

function section(heading: string, lines: string[]): string {
  return [`## ${heading}`, ...lines].join('\n');
}

export function buildLocalizedReport(input: {
  qualitativeMarkdown: string;
  facts: ReportFactsV1;
  language: ReportLanguage;
  nextSection?: string;
  missedQuestions: string[];
}): string {
  const copy = reportCopy(input.language);
  const { facts } = input;
  const sections: string[] = [input.qualitativeMarkdown.trim()];

  sections.push(section(copy.today, [
    `- ${copy.answered}: ${facts.today.answered}`,
    `- ${copy.correct}: ${facts.today.correct}`,
    `- ${copy.partial}: ${facts.today.partial}`,
    `- ${copy.incorrect}: ${facts.today.incorrect}`,
    ...(facts.today.byMode.length > 0
      ? [`- ${copy.byMode}: ${facts.today.byMode.map((row) => `${row.mode} ${row.correct}/${row.answered}`).join(', ')}`]
      : []),
  ]));

  if (facts.reviews) {
    sections.push(section(copy.review, [
      `- ${copy.dueNow}: ${facts.reviews.dueNow}`,
      `- ${copy.reviewAgain}: ${facts.reviews.reviewAgain}`,
      `- ${copy.next7}: ${facts.reviews.next7.map((row) => `${row.date} ${row.count}`).join(', ')}`,
    ]));
  }

  const goal = facts.weeklyGoal;
  const thisWeek = goal.weeks.length > 0 ? goal.weeks[goal.weeks.length - 1].answered : 0;
  sections.push(section(copy.weeklyGoal, [
    goal.target === null
      ? copy.goalNone
      : thisWeek >= goal.target
        ? copy.goalReached(thisWeek)
        : copy.goalLine(thisWeek, goal.target),
  ]));

  if (facts.simulations) {
    const latest = facts.simulations.recent[facts.simulations.recent.length - 1];
    sections.push(section(copy.simulations, [
      latest
        ? copy.simulationLine(latest.correct, facts.simulations.questionsAsked, facts.simulations.passMark)
        : '',
      ...(facts.simulations.mostMissed.length > 0
        ? [`- ${copy.mostMissed}: ${facts.simulations.mostMissed.map((row) => row.title).join(', ')}`]
        : []),
    ].filter(Boolean)));
  }

  if (facts.firstTry30d) {
    sections.push(section(copy.firstTry, [
      facts.firstTry30d.eligible < 10
        ? copy.firstTryThin(facts.firstTry30d.eligible)
        : copy.firstTryLine(facts.firstTry30d.clean, facts.firstTry30d.eligible),
    ]));
  }

  if (input.nextSection?.trim()) sections.push(input.nextSection.trim());
  if (input.missedQuestions.length > 0) {
    sections.push(section(copy.missed, input.missedQuestions));
  }
  sections.push('---', copy.disclaimer);

  return sections.filter(Boolean).join('\n\n');
}

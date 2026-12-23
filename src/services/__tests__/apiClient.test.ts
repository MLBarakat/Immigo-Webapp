import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError } from '../apiClient';

const loggerMock = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('../logger', () => ({ logger: loggerMock }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ApiClient active route contracts', () => {
  it('validates and returns the factual scorecard and question outcomes for an exam review', async () => {
    const examReview = {
      report: 'Civics practice result.',
      feedback: {
        summary: 'You answered one question correctly.',
        strengths: ['Strong recall'],
        suggestions: ['Review the Constitution'],
        recommendedMode: 'practice',
        recommendationReason: 'A short practice set can reinforce recall.',
      },
      scorecard: {
        testVersion: '2020',
        civics: {
          correct: 1,
          incorrect: 0,
          total: 1,
          accuracyPercent: 100,
          passAt: 12,
          thresholdReached: false,
        },
        english: { included: false, readingOutcome: 'not_required', writingOutcome: 'not_required' },
      },
      questionOutcomes: [{
        question: 'What is the supreme law of the land?',
        verdict: 'correct',
        acceptableAnswers: ['The Constitution'],
      }],
      suggestedFocus: [],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(examReview), { status: 200 }),
    ));

    await expect(
      new ApiClient('token', 'https://api.example.test').getMockExamFeedback('exam-1', 'en-US'),
    ).resolves.toEqual(examReview);
  });

  it('keeps the optional engine recommended choice on an exam review', async () => {
    const examReview = {
      report: 'Civics practice result.',
      feedback: {
        summary: 'You answered one question correctly.',
        strengths: ['Strong recall'],
        suggestions: ['Review the Constitution'],
        recommendedMode: 'study',
        recommendationReason: 'The plan suggests a guided review.',
        recommendedChoice: 'study',
      },
      scorecard: {
        testVersion: '2020',
        civics: {
          correct: 1,
          incorrect: 0,
          total: 1,
          accuracyPercent: 100,
          passAt: 12,
          thresholdReached: false,
        },
        english: { included: false, readingOutcome: 'not_required', writingOutcome: 'not_required' },
      },
      questionOutcomes: [],
      suggestedFocus: [],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(examReview), { status: 200 }),
    ));

    await expect(
      new ApiClient('token', 'https://api.example.test').getMockExamFeedback('exam-1', 'en-US'),
    ).resolves.toEqual(examReview);
  });

  it('rejects an incomplete exam scorecard instead of rendering unvalidated data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        report: '',
        feedback: {
          summary: '',
          strengths: [],
          suggestions: [],
          recommendedMode: 'practice',
          recommendationReason: '',
        },
        scorecard: { testVersion: '2020', civics: {}, english: {} },
        questionOutcomes: [],
      }), { status: 200 }),
    ));

    await expect(
      new ApiClient('token', 'https://api.example.test').getMockExamFeedback('exam-1', 'en-US'),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects an exam scorecard without the threshold fields', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        report: '',
        feedback: {
          summary: '',
          strengths: [],
          suggestions: [],
          recommendedMode: 'practice',
          recommendationReason: '',
        },
        scorecard: {
          testVersion: '2020',
          civics: { correct: 1, incorrect: 0, total: 1, accuracyPercent: 100 },
          english: { included: false, readingOutcome: 'not_required', writingOutcome: 'not_required' },
        },
        questionOutcomes: [],
      }), { status: 200 }),
    ));

    await expect(
      new ApiClient('token', 'https://api.example.test').getMockExamFeedback('exam-1', 'en-US'),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('transmits English exercise modality and idempotency key and parses the active exam stage', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: 'English writing, sentence one.',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: null,
      nextQuestion: 'The President lives in the White House.',
      examRunId: 'exam-1',
      examStage: 'writing',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await new ApiClient('token', 'https://api.example.test').postTranscript(
      'The President lives in the White House.',
      [],
      'session-1',
      null,
      { simulationMode: 'standard', examRunId: 'exam-1', inputMethod: 'text', requestId: 'request-1' },
    );

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      examRunId: 'exam-1', inputMethod: 'text', requestId: 'request-1',
    });
    expect(result.examStage).toBe('writing');
    expect(result.examRunId).toBe('exam-1');
  });

  it('parses the server-owned activity progress and degrades a malformed value', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        responseText: 'Next question',
        audioData: '',
        activityProgress: { answered: 4, setSize: 8, complete: false },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        responseText: 'Next question',
        audioData: '',
        activityProgress: { answered: 'four', setSize: 8, complete: false },
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new ApiClient('token', 'https://api.example.test');

    const parsed = await client.postTranscript('Answer', [], 'session-1', 'q-1', false);
    expect(parsed.activityProgress).toEqual({ answered: 4, setSize: 8, complete: false });

    const malformed = await client.postTranscript('Answer', [], 'session-1', 'q-1', false);
    expect(malformed.activityProgress).toBeNull();
  });

  it('sends the selected simulation mode and language for transcript turns', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: 'Next question',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: 'q-2',
      nextQuestion: 'Question two?',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await new ApiClient('token', 'https://api.example.test').postTranscript(
      'Answer',
      [],
      'session-1',
      'q-1',
      false,
      { simulationMode: 'study', preferredLanguage: 'es-ES', openingResponse: true }
    );

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      simulationMode: 'study',
      preferredLanguage: 'es-ES',
      openingResponse: true,
    });
  });

  it('passes an abort signal through to transcript requests for interruptions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: 'Next question',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: null,
      nextQuestion: null,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    await new ApiClient('token', 'https://api.example.test').postTranscript(
      'Please interrupt',
      [],
      null,
      null,
      { signal: controller.signal }
    );

    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).signal).toBe(controller.signal);
  });

  it('sends the selected simulation mode and language for session starts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: 'First question',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await new ApiClient('token', 'https://api.example.test').postSessionStart(
      'session-1',
      { simulationMode: 'practice', preferredLanguage: 'fr-FR', localHour: 14 }
    );

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      sessionStart: true,
      simulationMode: 'practice',
      preferredLanguage: 'fr-FR',
      localHour: 14,
    });
  });

  it('accepts a silent Practice session start that only selects the first question', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: '',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await new ApiClient('token', 'https://api.example.test').postSessionStart(
      'session-1',
      { simulationMode: 'practice' }
    );

    expect(result.responseText).toBe('');
    expect(result.audioData.byteLength).toBe(0);
    expect(result.nextItemId).toBe('q-1');
  });

  it('requests a spoken reminder without fabricating a user transcript', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: 'Take your time.',
      audioData: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await new ApiClient('token', 'https://api.example.test').postSilenceNudge('session-1', 'q-1');

    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toMatchObject({
      silenceNudge: true,
      sessionId: 'session-1',
      currentItemId: 'q-1',
    });
  });

  it('sends a speech-only progress summary request and decodes the returned Polly audio', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      responseText: "Today's progress: 8 of 10 correct (80%).",
      audioData: 'AQID',
      verdict: null,
      needsConfirmation: false,
      nextItemId: null,
      nextQuestion: null,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    const audio = await new ApiClient('token', 'https://api.example.test').synthesizeSpeechText(
      "Today's progress: 8 of 10 correct (80%).",
      {
        simulationMode: 'practice',
        preferredLanguage: 'fr-FR',
        voiceId: 'Lea',
        signal: controller.signal,
      }
    );

    const [url, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.test/transcript');
    expect(JSON.parse(String(request.body))).toMatchObject({
      speechSynthesis: true,
      speechText: "Today's progress: 8 of 10 correct (80%).",
      simulationMode: 'practice',
      preferredLanguage: 'fr-FR',
      voiceId: 'Lea',
    });
    expect(request.signal).toBe(controller.signal);
    expect(new Uint8Array(audio)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('accepts a successful account deletion response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ deleted: true }), { status: 200 })
    ));

    await expect(new ApiClient('token', 'https://api.example.test').deleteAccount()).resolves.toBeUndefined();
  });

  it('rejects a malformed account deletion response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    ));

    await expect(new ApiClient('token', 'https://api.example.test').deleteAccount())
      .rejects.toMatchObject({ name: 'ApiError', status: 500 });
  });

  it('accepts a successful session completion response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        success: true,
        date: '2026-09-10',
        reportMarkdown: 'Progress report text',
      }), { status: 200 })
    ));

    await expect(new ApiClient('token', 'https://api.example.test').completeSession('session-1'))
      .resolves.toEqual({ date: '2026-09-10', reportMarkdown: 'Progress report text' });
  });

  it('rejects a completed session response that does not include the committed report', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, date: '2026-09-10' }), { status: 200 })
    ));

    await expect(new ApiClient('token', 'https://api.example.test').completeSession('session-1'))
      .rejects.toMatchObject({ name: 'ApiError', status: 500 });
  });

  it('surfaces non-success session completion responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'aggregation failed' }), { status: 500 })
    ));

    await expect(new ApiClient('token', 'https://api.example.test').completeSession('session-1'))
      .rejects.toBeInstanceOf(ApiError);
  });
});

describe('ApiClient recommendation route contracts', () => {
  const planResponse = {
    plan: {
      engineVersion: 'reco-1.0.0',
      generatedAt: '2026-11-29T00:00:00.000Z',
      degraded: false,
      degradedReasons: [],
      primary: { id: 'start_mode:practice', type: 'start_mode', params: { mode: 'practice' } },
      secondary: [],
    },
    snapshotId: 'snapshot-1',
    engineMode: 'on',
  };

  it('validates and returns a recommendation plan response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(planResponse), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result).toEqual(planResponse);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.example.test/recommendations');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)))
      .toEqual({ action: 'plan', trigger: 'daily_first_open' });
  });

  it('normalizes progress facts from the unchanged full server plan', async () => {
    const serverPlan = {
      ...planResponse,
      plan: {
        ...planResponse.plan,
        coverage: { seen: 12, mastered: 8, poolSize: 128 },
        categories: [
          {
            categoryId: 'symbols',
            title: 'Symbols',
            poolSize: 20,
            seen: 5,
            coverage: 0.25,
            statusCounts: { unseen: 15, lapsed: 0, mastered: 2, solid: 1, shaky: 2, learning: 0 },
            dueCount: 2,
          },
        ],
        pacing: { proposedWeeklyTarget: 25 },
        items: { 'q-1': { status: 'shaky', pKnow: 0.4, dueAt: null } },
      },
      snapshotId: 'snapshot-server-plan',
      engineMode: 'on' as const,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(serverPlan), { status: 200 }),
    ));

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result.plan.progress).toEqual({
      coverage: { seen: 12, mastered: 8, poolSize: 128 },
      categories: [
        {
          categoryId: 'symbols',
          title: 'Symbols',
          poolSize: 20,
          seen: 5,
          coverage: 0.25,
          statusCounts: { unseen: 15, lapsed: 0, mastered: 2, solid: 1, shaky: 2, learning: 0 },
          dueCount: 2,
        },
      ],
      pacing: { proposedWeeklyTarget: 25 },
      items: { 'q-1': { status: 'shaky', dueAt: null } },
    });
  });

  it('keeps a valid plan reporting summary on progress facts', async () => {
    const reporting = {
      v: 1,
      review: { dueNow: 3, reviewAgain: 1, next7: [{ date: '2026-11-30', count: 2 }] },
      firstTry30d: { eligible: 12, clean: 9, weekly: [{ weekStart: '2026-11-24', eligible: 12, clean: 9 }] },
      activity: { activeDaysLast14: 5, daysSinceLastMock: 2 },
      simulations: null,
    };
    const serverPlan = {
      ...planResponse,
      plan: {
        ...planResponse.plan,
        coverage: { seen: 12, mastered: 8, poolSize: 128 },
        categories: [],
        pacing: { proposedWeeklyTarget: 25 },
        items: {},
        reporting,
      },
      engineMode: 'on' as const,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(serverPlan), { status: 200 }),
    ));

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result.plan.progress?.reporting).toEqual(reporting);
  });

  it('drops an invalid plan reporting block without dropping progress facts', async () => {
    const serverPlan = {
      ...planResponse,
      plan: {
        ...planResponse.plan,
        coverage: { seen: 12, mastered: 8, poolSize: 128 },
        categories: [],
        pacing: { proposedWeeklyTarget: 25 },
        items: {},
        reporting: { v: 2, review: 'malformed' },
      },
      engineMode: 'on' as const,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(serverPlan), { status: 200 }),
    ));

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result.plan.progress?.items).toEqual({});
    expect(result.plan.progress?.reporting).toBeUndefined();
  });

  it('rejects progress facts when a category status count is malformed', async () => {
    const malformed = JSON.parse(JSON.stringify(planResponse)) as typeof planResponse & {
      plan: { progress?: unknown };
    };
    malformed.plan.progress = {
      coverage: { seen: 12, mastered: 8, poolSize: 128 },
      categories: [
        {
          categoryId: 'symbols',
          title: 'Symbols',
          poolSize: 20,
          seen: 5,
          coverage: 0.25,
          dueCount: 2,
          // 'learning' status count missing -> malformed
          statusCounts: { unseen: 15, lapsed: 0, mastered: 2, solid: 1, shaky: 2 },
        },
      ],
      pacing: { proposedWeeklyTarget: 25 },
      items: {},
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(malformed), { status: 200 }),
    ));

    await expect(new ApiClient('token', 'https://api.example.test').postRecommendationPlan())
      .rejects.toMatchObject({ name: 'ApiError', status: 500 });
  });

  it('normalizes the server focus suggestion without applying it', async () => {
    const serverPlan = {
      ...planResponse,
      plan: {
        ...planResponse.plan,
        sessionPlan: {
          focus: {
            all: false,
            categoryIds: ['symbols', 'holidays', 'rights-and-responsibilities'],
          },
        },
      },
      engineMode: 'on' as const,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(serverPlan), { status: 200 }),
    ));

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result.plan.sessionPlan).toEqual({
      focus: {
        all: false,
        categoryIds: ['symbols', 'holidays', 'rights-and-responsibilities'],
      },
    });
  });

  it('ignores a malformed server focus suggestion instead of applying it', async () => {
    const malformed = JSON.parse(JSON.stringify(planResponse)) as typeof planResponse & {
      plan: { sessionPlan?: unknown };
    };
    malformed.plan.sessionPlan = {
      focus: { all: false, categoryIds: ['symbols', 'holidays', 'rights', 'geography'] },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(malformed), { status: 200 }),
    ));

    const result = await new ApiClient('token', 'https://api.example.test')
      .postRecommendationPlan({ trigger: 'daily_first_open' });

    expect(result.plan.sessionPlan).toBeUndefined();
  });

  it('rejects malformed right-panel progress facts', async () => {
    const malformed = JSON.parse(JSON.stringify(planResponse)) as typeof planResponse & {
      plan: { progress?: unknown };
    };
    malformed.plan.progress = {
      coverage: { seen: 12, mastered: 8, poolSize: 128 },
      categories: [],
      pacing: { proposedWeeklyTarget: '25' },
      items: {},
      profile: { profileComplete: true },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(malformed), { status: 200 }),
    ));

    await expect(new ApiClient('token', 'https://api.example.test').postRecommendationPlan())
      .rejects.toMatchObject({ name: 'ApiError', status: 500 });
  });

  it('validates event and history responses and rejects malformed shapes', async () => {
    const eventFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ recorded: true }), { status: 200 }));
    vi.stubGlobal('fetch', eventFetch);
    await expect(new ApiClient('token', 'https://api.example.test').postRecommendationEvent({
      snapshotId: 'snapshot-1',
      actionId: 'start_mode:practice',
      event: 'shown',
      surface: 'next_step_card',
    })).resolves.toEqual({ recorded: true });
    expect(JSON.parse(String((eventFetch.mock.calls[0]?.[1] as RequestInit).body))).toMatchObject({
      action: 'event', snapshotId: 'snapshot-1', actionId: 'start_mode:practice',
    });

    const point = {
      createdAt: '2026-11-29T00:00:00.000Z',
      stage: 'foundation',
      coverage: 0.1,
      masteredItems: 1,
      poolSize: 128,
      testVersion: '2020',
      trigger: 'daily_first_open',
    };
    const historyFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ points: [point] }), { status: 200 }));
    vi.stubGlobal('fetch', historyFetch);
    await expect(new ApiClient('token', 'https://api.example.test').postRecommendationHistory(30))
      .resolves.toEqual({ points: [point] });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ plan: {} }), { status: 200 })));
    await expect(new ApiClient('token', 'https://api.example.test').postRecommendationPlan())
      .rejects.toMatchObject({ name: 'ApiError', status: 500 });
  });
});

describe('ApiClient expired session (UIF-0012)', () => {
  it('replaces the raw 401 server text with a session-expired message and keeps the status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Invalid JWT' }), { status: 401 }),
    ));
    const client = new ApiClient('token', 'https://api.example.test');

    const failure = await client.getMockExamFeedback('exam-1', 'en-US').catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).status).toBe(401);
    expect((failure as ApiError).message).toMatch(/session (has )?expired.*sign in again/i);
    expect((failure as ApiError).message).not.toMatch(/invalid jwt/i);
    vi.unstubAllGlobals();
  });

  it('keeps the server message for other errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Boom' }), { status: 500 }),
    ));
    const failure = await new ApiClient('token', 'https://api.example.test')
      .getMockExamFeedback('exam-1', 'en-US').catch((err: unknown) => err);
    expect((failure as ApiError).message).toBe('Boom');
    vi.unstubAllGlobals();
  });
});

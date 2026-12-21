import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CenterPanel } from '../CenterPanel';

vi.mock('../VoiceHub', () => ({
  VoiceHub: ({ onStartSession }: { onStartSession: () => void }) => (
    <button aria-label="Voice microphone" onClick={onStartSession} />
  ),
}));

afterEach(() => {
  cleanup();
});

type CenterPanelOverrides = Partial<Parameters<typeof CenterPanel>[0]>;

function centerPanelElement(overrides: CenterPanelOverrides = {}) {
  return (
    <CenterPanel
      conversationHistory={[]}
      displayUser={{ name: 'Alex Morgan', initials: 'AM' }}
      interimTranscript=""
      appStatus="idle"
      isModelLoading={false}
      isVadReady={false}
      isSessionActive={false}
      isVoiceSessionActive={false}
      englishStage={null}
      errorMessage={null}
      hasMoreHistory={false}
      onSendMessage={vi.fn()}
      onStartSession={vi.fn()}
      onEndSession={vi.fn()}
      onLoadOlder={vi.fn()}
      onEnglishAction={vi.fn()}
      onClearError={vi.fn()}
      {...overrides}
    />
  );
}

function renderCenterPanel(overrides: CenterPanelOverrides = {}) {
  return render(centerPanelElement(overrides));
}

const conversation = [{
  id: 'message-1',
  role: 'assistant' as const,
  content: 'Welcome to your interview.',
  timestamp: '2025-01-01T12:00:00.000Z',
}];

describe('CenterPanel text interview flow', () => {
  it.each([
    ['standard', 'Type your answer to the officer…'],
    ['practice', 'Type your answer…'],
    ['study', 'Type your answer or ask a question…'],
  ] as const)('uses the %s placeholder', (simulationMode, placeholder) => {
    renderCenterPanel({ simulationMode });
    expect(screen.getByTestId('centerpanel-input').getAttribute('placeholder')).toBe(placeholder);
  });

  it('renders a card in the chat stage and removes the old banner and sheet slots', () => {
    renderCenterPanel({ stageCard: <div data-testid="test-card">Daily brief</div> });

    expect(screen.getByTestId('card-stage')).toBeDefined();
    expect(screen.getByTestId('card-stage-card')).toBeDefined();
    expect(screen.getByTestId('test-card')).toBeDefined();
    expect(screen.queryByTestId('card-banner-slot')).toBeNull();
    expect(screen.queryByTestId('card-sheet-overlay')).toBeNull();
  });

  it('makes the chat inert and announces nothing when a card owns the stage', () => {
    renderCenterPanel({
      stageCard: <div data-testid="test-card">Daily brief</div>,
      conversationHistory: conversation,
    });

    const chat = screen.getByTestId('card-stage-chat');
    expect(chat.getAttribute('aria-hidden')).toBe('true');
    expect((chat as HTMLElement & { inert: boolean }).inert).toBe(true);
  });

  it('removes the old title/subtitle header in favour of the floating status island', () => {
    renderCenterPanel();

    expect(screen.queryByText('Naturalization Interview')).toBeNull();
    expect(screen.queryByText('Practice Session')).toBeNull();
    const wrapper = screen.getByTestId('app-status-island-wrapper');
    expect(wrapper.className).toContain('absolute');
    expect(screen.getByTestId('app-status-island')).toBeDefined();
    expect(screen.getByText('Ready')).toBeDefined();
  });

  it.each([
    ['idle', 'Ready'],
    ['connecting', 'Ready'],
  ] as const)('centres the "%s" status label without a dot so the word is truly centred', (appStatus, label) => {
    renderCenterPanel({ appStatus });

    const status = screen.getByRole('status');
    const statusText = screen.getByText(label);
    const island = screen.getByTestId('app-status-island');

    expect(status.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(status.contains(statusText)).toBe(true);
    expect(status.className).toContain('items-center');
    expect(status.className).toContain('justify-center');
    expect(status.className).toContain('whitespace-nowrap');
    expect(island.className).toContain('justify-center');
    expect(island.className).toContain('px-4');
  });

  it.each([
    ['listening', 'Listening…'],
    ['processing', 'Thinking…'],
    ['speaking', 'Speaking…'],
    ['error', 'Error'],
    ['preparing', 'Preparing…'],
  ] as const)('centres the dot and "%s" status label together as one unit on a single line', (appStatus, label) => {
    renderCenterPanel({ appStatus });

    const status = screen.getByRole('status');
    const dot = status.querySelector('[aria-hidden="true"]');
    const statusText = screen.getByText(label);
    const island = screen.getByTestId('app-status-island');

    expect(status.className).toContain('items-center');
    expect(status.className).toContain('justify-center');
    expect(status.className).toContain('whitespace-nowrap');
    expect(dot).not.toBeNull();
    expect(status.contains(statusText)).toBe(true);
    expect(island.className).toContain('justify-center');
    expect(island.className).toContain('px-4');
  });

  it('disables the text composer and send button while preparing', () => {
    renderCenterPanel({ appStatus: 'preparing' });

    expect((screen.getByTestId('centerpanel-input') as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByTestId('centerpanel-send') as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders a transition error alert when transitionError is set', () => {
    renderCenterPanel({ transitionError: 'Switching failed — tap to retry' });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Switching failed — tap to retry');
  });

  it('slides the status island away while the conversation is scrolled and reveals it on input interaction', () => {
    renderCenterPanel({ conversationHistory: conversation });

    const wrapper = screen.getByTestId('app-status-island-wrapper');
    const island = screen.getByTestId('app-status-island');
    expect(wrapper.getAttribute('data-visible')).toBe('true');
    // The island must slide (transform) rather than just fade in/out.
    expect(wrapper.className).toContain('transition-transform');
    expect(wrapper.className).toContain('duration-[800ms]');
    expect(wrapper.className).not.toContain('opacity');
    expect(island.className).toContain('opacity-100');

    fireEvent.wheel(screen.getByRole('log'));

    expect(wrapper.getAttribute('data-visible')).toBe('false');
    // While hiding, the island stays opaque during the slide and only fades
    // once it is clipped by the panel edge.
    expect(island.className).toContain('opacity-0');
    expect(island.className).toContain('delay-[600ms]');

    fireEvent.pointerDown(screen.getByRole('textbox', { name: 'Type your response' }));

    expect(wrapper.getAttribute('data-visible')).toBe('true');
    expect(island.className).toContain('opacity-100');
  });

  it('reveals the status island when the app status changes', () => {
    const { rerender } = renderCenterPanel({ conversationHistory: conversation });

    const wrapper = screen.getByTestId('app-status-island-wrapper');
    fireEvent.touchMove(screen.getByRole('log'));
    expect(wrapper.getAttribute('data-visible')).toBe('false');

    rerender(centerPanelElement({ conversationHistory: conversation, appStatus: 'processing' }));

    expect(wrapper.getAttribute('data-visible')).toBe('true');
    expect(screen.getByText('Thinking…')).toBeDefined();
  });

  it('hides the session timer in every UI state', () => {
    const { rerender } = renderCenterPanel({
      isSessionActive: true,
      isVoiceSessionActive: true,
      appStatus: 'listening',
    });

    expect(screen.queryByTestId('session-timer')).toBeNull();

    rerender(centerPanelElement({ isSessionActive: true, isVoiceSessionActive: false }));

    expect(screen.queryByTestId('session-timer')).toBeNull();
    expect(screen.getByText('Ready')).toBeDefined();
  });

  it('shows the Standard Interview timer below the status and formats long interviews', () => {
    renderCenterPanel({ standardInterviewElapsedSeconds: 3661 });

    const timer = screen.getByRole('timer', { name: 'Interview time: 01:01:01' });
    expect(timer.textContent).toBe('01:01:01');
    expect(timer.compareDocumentPosition(screen.getByTestId('app-status-island')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('hides the Standard Interview timer when paused or complete', () => {
    const { rerender } = renderCenterPanel({ standardInterviewElapsedSeconds: 65 });
    expect(screen.getByTestId('standard-interview-timer').textContent).toBe('01:05');

    rerender(centerPanelElement({ standardInterviewElapsedSeconds: null }));

    expect(screen.queryByTestId('standard-interview-timer')).toBeNull();
  });

  it('allows text input before a session without activating voice conversation', () => {
    const onStartSession = vi.fn();
    const onSendMessage = vi.fn();

    renderCenterPanel({ onStartSession, onSendMessage });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    const sendButton = screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement;
    expect(input.disabled).toBe(false);
    expect(sendButton.disabled).toBe(true);

    fireEvent.change(input, { target: { value: 'My typed answer' } });
    expect(sendButton.disabled).toBe(false);
    fireEvent.click(sendButton);

    expect(onSendMessage).toHaveBeenCalledWith('My typed answer');
    expect(onStartSession).not.toHaveBeenCalled();
    expect(input.value).toBe('');
  });

  it('keeps text input and send disabled during a voice session', () => {
    renderCenterPanel({ isSessionActive: true, isVoiceSessionActive: true, appStatus: 'speaking' });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders Ready, never Thinking, while a voice session is only connecting to the mic', () => {
    renderCenterPanel({ isSessionActive: true, isVoiceSessionActive: true, appStatus: 'connecting' });

    // The mic-permission / setup window must not look like work in progress.
    expect(screen.queryByText(/Thinking/)).toBeNull();
    expect(screen.getByText('Ready')).toBeTruthy();
  });

  it('does not show a text-session start button', () => {
    renderCenterPanel();

    expect(screen.queryByRole('button', { name: 'Start interview with text' })).toBeNull();
  });

  it('enables text input and send controls during the interview', () => {
    renderCenterPanel({ isSessionActive: true });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    fireEvent.change(input, {
      target: { value: 'My typed answer' },
    });
    expect((screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps text interaction available while the AI is processing or speaking', () => {
    const onSendMessage = vi.fn();
    renderCenterPanel({ isSessionActive: true, appStatus: 'speaking', onSendMessage });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    const sendButton = screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: 'Let me clarify' } });

    expect(input.disabled).toBe(false);
    expect(sendButton.disabled).toBe(false);
    fireEvent.click(sendButton);
    expect(onSendMessage).toHaveBeenCalledWith('Let me clarify');
  });

  it('disables Send while the officer is processing and re-enables it afterwards', () => {
    const { rerender } = renderCenterPanel({ isSessionActive: true, appStatus: 'processing' });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Let me clarify' } });
    expect((screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled).toBe(true);

    rerender(centerPanelElement({ isSessionActive: true, appStatus: 'idle' }));
    expect((screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps typed text and shows an inline error when the send fails', async () => {
    const onSendMessage = vi.fn().mockRejectedValue(new Error('network down'));
    renderCenterPanel({ isSessionActive: true, onSendMessage });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'My typed answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText("Couldn't send. Try again.")).toBeDefined();
    expect(onSendMessage).toHaveBeenCalledWith('My typed answer');
    expect(input.value).toBe('My typed answer');
  });

  it('flushes the composer immediately on send, even while the turn is still pending', () => {
    const onSendMessage = vi.fn().mockReturnValue(new Promise(() => {}));
    renderCenterPanel({ isSessionActive: true, onSendMessage });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'My typed answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(onSendMessage).toHaveBeenCalledWith('My typed answer');
    expect(input.value).toBe('');
    expect(input.style.height).toBe('');
  });

  it('flushes the composer when Enter submits and the handler is synchronous', () => {
    renderCenterPanel({ isSessionActive: true, onSendMessage: vi.fn() });

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Enter to send' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(input.value).toBe('');
  });

  it('places Send and microphone controls inside the input and provides two initial text lines', () => {
    renderCenterPanel();

    const input = screen.getByRole('textbox', { name: 'Type your response' }) as HTMLTextAreaElement;
    expect(input.rows).toBe(2);
    expect(input.parentElement?.querySelector('[aria-label="Send message"]')).not.toBeNull();
    expect(input.parentElement?.querySelector('[aria-label="Voice microphone"]')).not.toBeNull();
    const controls = input.parentElement?.querySelector('.absolute');
    expect(controls?.className).toContain('top-1/2');
    expect(controls?.className).toContain('-translate-y-1/2');
  });

  it('activates voice conversation only when the microphone is clicked', () => {
    const onStartSession = vi.fn();
    renderCenterPanel({ onStartSession });

    fireEvent.click(screen.getByRole('button', { name: 'Voice microphone' }));
    expect(onStartSession).toHaveBeenCalledOnce();
  });

  it('shows the blocking focus card in the stage while the composer stays mounted and locked', () => {
    const onFocusOnboardingSubmit = vi.fn();
    renderCenterPanel({
      focusOnboarding: { mode: 'practice', submitting: false, error: null },
      learningGoal: 'Symbols',
      onFocusOnboardingSubmit,
    });

    expect(screen.getByRole('heading', { name: 'Choose your focus' })).toBeDefined();
    expect(screen.getByTestId('focus-onboarding-card')).toBeDefined();
    const input = screen.getByTestId('centerpanel-input') as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
    expect(screen.getByTestId('composer-locked-announcement')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onFocusOnboardingSubmit).toHaveBeenCalledWith({
      selectedIds: ['symbols'],
      allFocusAreas: false,
    });
  });
});

describe('CenterPanel activity exit visibility', () => {
  it('has no exit control when no activity owns the composer', () => {
    renderCenterPanel();
    expect(screen.queryByRole('button', { name: /Exit/ })).toBeNull();
  });

  it('renders exactly one exit control while an activity is active', () => {
    renderCenterPanel({ activityState: 'active' });
    // Default mode is standard; the ring is the only exit control.
    expect(screen.getAllByRole('button', { name: /Exit/ })).toHaveLength(1);
  });

  it('centres the exit control vertically like Send and Voice and keeps it clickable in voice mode', () => {
    const onExitActivity = vi.fn();
    renderCenterPanel({
      activityState: 'active',
      isSessionActive: true,
      isVoiceSessionActive: true,
      onExitActivity,
    });

    const exit = screen.getByRole('button', { name: /Exit/ });
    const slot = exit.closest('[data-testid="activity-exit-wrapper"]')?.parentElement as HTMLElement;
    expect(slot.className).toContain('top-1/2');
    expect(slot.className).toContain('-translate-y-1/2');
    // Positioned (absolute) so it paints above the disabled textarea in voice mode.
    expect(slot.className).toContain('absolute');
    expect((exit as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(exit);
    expect(onExitActivity).toHaveBeenCalledTimes(1);
  });

  it('animates the exit ring with a real element that reduced-motion hides', () => {
    renderCenterPanel({ activityState: 'active' });
    const pulse = screen.getByTestId('activity-exit-pulse');
    expect(pulse.className).toContain('motion-safe:animate-exit-ring');
    expect(pulse.className).toContain('motion-reduce:hidden');
  });

  it('hides the exit control while the Ready gate is shown', () => {
    renderCenterPanel({ activityState: 'active', awaitingReady: true });
    expect(screen.queryByRole('button', { name: /Exit/ })).toBeNull();
  });

  it('keeps the Speak and Type choices usable while the Ready gate holds the composer closed', () => {
    const onMessageAction = vi.fn();
    const speak = { kind: 'ready' as const, input: 'voice' as const, label: 'Speak', ariaLabel: 'Answer by speaking' };
    const type = { kind: 'ready' as const, input: 'text' as const, label: 'Type', ariaLabel: 'Answer by typing' };
    renderCenterPanel({
      activityState: 'active',
      awaitingReady: true,
      onMessageAction,
      conversationHistory: [{ ...conversation[0], actions: [speak, type] }],
    });

    // The gate keeps typing and the microphone closed, but its own buttons are
    // the only way past it, so they must stay enabled.
    expect((screen.getByTestId('centerpanel-input') as HTMLTextAreaElement).disabled).toBe(true);
    const speakButton = screen.getByRole('button', { name: 'Answer by speaking' }) as HTMLButtonElement;
    const typeButton = screen.getByRole('button', { name: 'Answer by typing' }) as HTMLButtonElement;
    expect(speakButton.disabled).toBe(false);
    expect(typeButton.disabled).toBe(false);
    fireEvent.click(typeButton);
    expect(onMessageAction).toHaveBeenCalledWith('message-1', type);
  });

  it('hides the exit control once the activity is ending or ended', () => {
    renderCenterPanel({ activityState: 'ended' });
    expect(screen.queryByRole('button', { name: /Exit/ })).toBeNull();
  });
});

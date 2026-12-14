import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/react';
import { VoiceHub } from '../VoiceHub';
import { MIC_CONSENT_VERSION } from '../../utils/micConsent';

// Mock the nested sub-component to prevent rendering dependencies from polluting tests
vi.mock('../AnimatedStatusButton', () => ({
  AnimatedStatusButton: vi.fn(() => <div data-testid="mock-animated-button" />),
}));

vi.mock('../../logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('Interaction Viewport Validation: VoiceHub', () => {
  let mockStartSession: Mock;
  let mockEndSession: Mock;

  beforeEach(() => {
    mockStartSession = vi.fn();
    mockEndSession = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('renders a compact microphone control without status or timer text', () => {
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        onMicConsent={vi.fn().mockResolvedValue(undefined)}
      />
    );

    const interactiveButton = screen.getByRole('button', { name: /start voice/i }) as HTMLButtonElement;
    expect(interactiveButton).not.toBeNull();
    expect(interactiveButton.disabled).toBe(false);
    
    // Validate structural WAI-ARIA compliance attributes
    expect(interactiveButton.getAttribute('aria-busy')).toBe('false');
    expect(interactiveButton.getAttribute('aria-live')).toBe('polite');
    expect(interactiveButton.className).toContain('w-11');
    expect(interactiveButton.className).toContain('h-11');
    expect(interactiveButton.className).toContain('rounded-full');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('00:00')).toBeNull();
  });

  it('keeps pause available while voice mode is processing', () => {
    vi.spyOn(performance, 'now').mockReturnValue(100);
    render(
      <VoiceHub
        status="processing"
        isSessionActive={true}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        onMicConsent={vi.fn().mockResolvedValue(undefined)}
      />
    );

    const interactiveButton = screen.getByRole('button', { name: 'Pause' }) as HTMLButtonElement;
    
    expect(interactiveButton.disabled).toBe(false);
    expect(interactiveButton.title).toBe('Pause');
    expect(interactiveButton.getAttribute('aria-busy')).toBe('false');
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(interactiveButton);
    expect(mockStartSession).not.toHaveBeenCalled();
    expect(mockEndSession).toHaveBeenCalledOnce();
  });

  it('keeps mic button idle during text mode when voice mode is not active', async () => {
    const { AnimatedStatusButton } = await import('../AnimatedStatusButton');
    render(
      <VoiceHub
        status="processing"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
      />
    );

    expect(AnimatedStatusButton).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'idle' }),
      expect.anything()
    );
  });

  it('flashes and blocks starting until the speech listener is ready', () => {
    const { rerender } = render(
      <VoiceHub
        status="idle"
        isModelLoading={true}
        isVadReady={false}
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
      />
    );

    const button = screen.getByRole('button', { name: /start voice/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.className).toContain('animate-pulse');
    expect(button.title).toContain('Preparing voice listener');
    fireEvent.mouseEnter(button);
    expect(screen.getAllByText(/Preparing voice listener/).length).toBeGreaterThan(0);
    rerender(
      <VoiceHub
        status="idle"
        isModelLoading={true}
        isVadReady={false}
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
      />
    );
    expect(screen.getAllByText(/Preparing voice listener/).length).toBeGreaterThan(0);
    fireEvent.click(button);
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('should suppress rapid click spamming patterns to safeguard background audio recording channels', () => {
    let mockTime = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => mockTime);

    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        micConsentVersion={MIC_CONSENT_VERSION}
        onMicConsent={vi.fn().mockResolvedValue(undefined)}
      />
    );

    const interactiveButton = screen.getByRole('button', { name: /start voice/i });

    // Simulate rapid, consecutive user click inputs
    fireEvent.click(interactiveButton);
    mockTime += 100;
    fireEvent.click(interactiveButton);
    mockTime += 100;
    fireEvent.click(interactiveButton);

    // Verify the system processes the initial click but drops subsequent rapid inputs
    expect(mockStartSession).toHaveBeenCalledTimes(1);
    expect(mockEndSession).not.toHaveBeenCalled();

    // Advance virtual clocks past the protective 800 ms interaction guard window
    mockTime += 1000;

    // Verify inputs are accepted normally after the safety window expires
    fireEvent.click(interactiveButton);
    expect(mockStartSession).toHaveBeenCalledTimes(2);
  });

  it('requests the microphone in the same tap before the asynchronous session start', () => {
    const events: string[] = [];
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={() => { events.push('start'); }}
        onEndSession={mockEndSession}
        micConsentVersion={MIC_CONSENT_VERSION}
        onPrepareMic={() => { events.push('prepare'); return Promise.resolve(true); }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /start voice/i }));
    expect(events).toEqual(['prepare', 'start']);
  });

  it('starts microphone permission from the consent acceptance tap before awaiting consent persistence', async () => {
    const events: string[] = [];
    let finishConsent: (() => void) | undefined;
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={() => { events.push('start'); }}
        onEndSession={mockEndSession}
        micConsentVersion={null}
        onPrepareMic={() => { events.push('prepare'); return Promise.resolve(true); }}
        onMicConsent={() => {
          events.push('persist-consent');
          return new Promise<void>(resolve => { finishConsent = resolve; });
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /start voice/i }));
    fireEvent.click(screen.getByRole('button', { name: /I understand/i }));
    expect(events.slice(0, 2)).toEqual(['prepare', 'persist-consent']);
    expect(events).not.toContain('start');
    finishConsent?.();
    await vi.waitFor(() => expect(events).toContain('start'), { timeout: 5000 });
  });

  it('surfaces the tap-to-hear banner while a blocked audio turn is parked', () => {
    render(
      <VoiceHub
        status="speaking"
        isSessionActive={true}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        isAudioRetryPending={true}
      />
    );

    expect(screen.getByText('Tap anywhere to hear the answer')).toBeTruthy();
  });

  it('renders idle and stays tappable while a session is only connecting to the mic', async () => {
    const { AnimatedStatusButton } = await import('../AnimatedStatusButton');
    vi.spyOn(performance, 'now').mockReturnValue(100);
    render(
      <VoiceHub
        status="connecting"
        isSessionActive={true}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
      />
    );

    // Visuals must read as idle: a mic-consent prompt is not work in progress.
    expect(AnimatedStatusButton).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'idle' }),
      expect.anything()
    );

    const interactiveButton = screen.getByRole('button', { name: 'Pause' }) as HTMLButtonElement;
    expect(interactiveButton.disabled).toBe(false);
    expect(interactiveButton.getAttribute('aria-busy')).toBe('false');

    // The tap is the only cancel path for a hung mic prompt.
    fireEvent.click(interactiveButton);
    expect(mockEndSession).toHaveBeenCalledOnce();
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('shows no audio-retry banner during normal playback', () => {
    render(
      <VoiceHub
        status="speaking"
        isSessionActive={true}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        isAudioRetryPending={false}
      />
    );

    expect(screen.queryByText('Tap anywhere to hear the answer')).toBeNull();
  });

  it('waits for explicit consent before starting the first microphone session', async () => {
    const onMicConsent = vi.fn().mockResolvedValue(undefined);
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        onMicConsent={onMicConsent}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /start voice/i }));
    expect(mockStartSession).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Microphone & voice' });
    const overlay = dialog.parentElement;
    expect(overlay?.className).toContain('fixed');
    expect(overlay?.className).toContain('inset-0');
    expect(overlay?.className).toContain('items-center');
    expect(overlay?.parentElement).toBe(document.body);

    fireEvent.click(screen.getByRole('button', { name: /I understand.*start/i }));
    await vi.waitFor(() => expect(onMicConsent).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await vi.waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it('starts a session without showing consent when the user has already consented', () => {
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        micConsentVersion={MIC_CONSENT_VERSION}
        onMicConsent={vi.fn().mockResolvedValue(undefined)}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /start voice/i }));
    expect(screen.queryByText(/I understand.*start/i)).toBeNull();
    expect(mockStartSession).toHaveBeenCalledTimes(1);
  });

  it('does not start recording if saving the consent fails', async () => {
    render(
      <VoiceHub
        status="idle"
        isSessionActive={false}
        onStartSession={mockStartSession}
        onEndSession={mockEndSession}
        onMicConsent={vi.fn().mockRejectedValue(new Error('Could not save consent.'))}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /start voice/i }));
    fireEvent.click(screen.getByRole('button', { name: /I understand.*start/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not save consent.');
    expect(mockStartSession).not.toHaveBeenCalled();
  });
});


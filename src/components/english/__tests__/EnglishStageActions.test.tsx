import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnglishStageActions } from '../EnglishStageActions';

afterEach(() => {
  cleanup();
});

describe('EnglishStageActions', () => {
  it('renders start voice and skip for reading in text mode', () => {
    render(
      <EnglishStageActions
        section="reading"
        inputMethod="text"
        micAvailable={false}
        onAction={vi.fn()}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(2);
    expect(buttons.map((b) => b.textContent)).toContain('Start voice for reading');
    expect(buttons.map((b) => b.textContent)).toContain('Skip reading practice');
  });

  it('renders switch to typing for writing in voice mode', () => {
    render(
      <EnglishStageActions
        section="writing"
        inputMethod="voice"
        micAvailable={true}
        onAction={vi.fn()}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(1);
    expect(buttons[0].textContent).toContain('Switch to typing');
  });

  it('shows the section instruction even when the input method matches', () => {
    render(
      <EnglishStageActions
        section="reading"
        inputMethod="voice"
        micAvailable={true}
        onAction={vi.fn()}
      />,
    );
    expect(screen.getByText('Read the sentence on screen out loud.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('shows the writing instruction when typing is already active', () => {
    render(
      <EnglishStageActions
        section="writing"
        inputMethod="text"
        micAvailable={true}
        onAction={vi.fn()}
      />,
    );
    expect(screen.getByText('Listen to the sentence, then type it.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('invokes onAction with the chosen action', () => {
    const onAction = vi.fn();
    render(
      <EnglishStageActions
        section="reading"
        inputMethod="text"
        micAvailable={false}
        onAction={onAction}
      />,
    );
    fireEvent.click(screen.getByText('Start voice for reading'));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'english',
        section: 'reading',
        action: 'startVoice',
      }),
    );

    fireEvent.click(screen.getByText('Skip reading practice'));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'english',
        section: 'reading',
        action: 'skip',
      }),
    );
  });
});

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import { ReportMarkdown } from '../ReportMarkdown';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

describe('ReportMarkdown', () => {
  it('renders ## headings, lists, emphasis, paragraphs and thematic breaks', () => {
    const markdown = [
      '## Recorded Civics Results',
      '- Questions graded: 5',
      '- Correct: 3',
      '',
      '*Disclaimer: ImmiGO is not affiliated with USCIS.*',
      '---',
      '## What to Practice Next',
      '- Suggested mode: Practice',
      '',
      'Plain paragraph text here.',
    ].join('\n');

    render(<ReportMarkdown markdown={markdown} />);

    expect(screen.getByRole('heading', { level: 2, name: /Recorded Civics Results/ })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /What to Practice Next/ })).not.toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Suggested mode: Practice')).not.toBeNull();
    expect(screen.getByText(/ImmiGO is not affiliated/)).not.toBeNull();
    expect(screen.getByText('Plain paragraph text here.')).not.toBeNull();
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });

  it('escapes HTML so it is never rendered as markup (XSS)', () => {
    const markdown = [
      '## Recorded Civics Results',
      '- <script>alert(\'xss\')</script>',
      '- <img src=x onerror=alert(1)>',
    ].join('\n');

    render(<ReportMarkdown markdown={markdown} />);

    expect(screen.getByText("<script>alert('xss')</script>")).not.toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).not.toBeNull();
    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('renders unrecognized markup as plain text', () => {
    const markdown = ['# Not a level-two heading', '', 'Just a plain line.'].join('\n');
    render(<ReportMarkdown markdown={markdown} />);
    expect(screen.getByText('# Not a level-two heading')).not.toBeNull();
    expect(screen.getByText('Just a plain line.')).not.toBeNull();
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
  });

  it('handles empty markdown gracefully', () => {
    render(<ReportMarkdown markdown="" />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('applies the direction attribute', async () => {
    await i18n.changeLanguage('ar-SA');
    render(<ReportMarkdown markdown="## Recorded Civics Results" />);
    expect(screen.getByTestId('report-markdown').getAttribute('dir')).toBe('rtl');
  });
});

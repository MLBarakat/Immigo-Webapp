import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActivityCalendar } from '../ActivityCalendar';
import { deriveActivityStreak, type ActivityCalendarDay } from '../../../utils/activityCalendar';
import type { ChartLabels } from '../../charts/ProgressCharts';

afterEach(cleanup);

const chartLabels: ChartLabels = { showAsTable: 'Show as table' };

const days: ActivityCalendarDay[] = [
  '2026-11-25',
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
  '2026-12-07',
  '2026-12-08',
].map((date) => ({ date, correct: 0, partial: 0, incorrect: 0 }));

const labels = (locale: 'en-US' | 'es-ES' | 'fr-FR' | 'ar-SA') => {
  const copy = {
    'en-US': {
      activeDays: 'Active {{n}} of 14 days',
      dayLabel: '{{day}} · {{count}} answers',
      empty: 'Practice a few questions to start your activity calendar.',
      tableDay: 'Day',
      tablePracticed: 'Answers',
      legendLess: 'Less',
      legendMore: 'More',
    },
    'es-ES': {
      activeDays: 'Actividad en {{n}} de 14 días',
      dayLabel: '{{day}} · {{count}} respuestas',
      empty: 'Practica algunas preguntas para empezar tu calendario de actividad.',
      tableDay: 'Día',
      tablePracticed: 'Respuestas',
      legendLess: 'Menos',
      legendMore: 'Más',
    },
    'fr-FR': {
      activeDays: 'Actif {{n}} jours sur 14',
      dayLabel: '{{day}} · {{count}} réponses',
      empty: "Entraînez-vous sur quelques questions pour lancer votre calendrier d'activité.",
      tableDay: 'Jour',
      tablePracticed: 'Réponses',
      legendLess: 'Moins',
      legendMore: 'Plus',
    },
    'ar-SA': {
      activeDays: 'نشط {{n}} من 14 يومًا',
      dayLabel: '{{day}} · {{count}} إجابات',
      empty: 'تدرّب على بعض الأسئلة لبدء تقويم نشاطك.',
      tableDay: 'اليوم',
      tablePracticed: 'الإجابات',
      legendLess: 'أقل',
      legendMore: 'أكثر',
    },
  }[locale];

  return {
    ...copy,
    ariaLabel:
      locale === 'ar-SA'
        ? 'نشاط التدريب خلال آخر 14 يومًا'
        : 'Practice activity over the last 14 days',
  };
};

function renderCalendar(overrides: Partial<Parameters<typeof ActivityCalendar>[0]> = {}) {
  const locale = overrides.locale ?? 'en-US';
  return render(
    <ActivityCalendar
      days={days}
      activeDays={0}
      accountDate="2026-12-08"
      locale={locale}
      direction="ltr"
      labels={labels('en-US')}
      chartLabels={chartLabels}
      {...overrides}
    />,
  );
}

function cells() {
  return Array.from(
    screen.getByTestId('activity-calendar-grid').querySelectorAll('[role="img"]'),
  );
}

describe('ActivityCalendar (PR-D L-3, L-4)', () => {
  it('renders exactly 14 cells, two locale weeks, with today outlined and future days dashed', () => {
    renderCalendar();

    const all = cells();
    expect(all).toHaveLength(14);
    expect(all.filter((cell) => cell.getAttribute('data-today') === 'true')).toHaveLength(1);
    // en-US starts the week on Sunday: 2026-12-08 is in the second row, so
    // the strip runs 2026-11-29 … 2026-12-12 and four days are in the future.
    expect(all.filter((cell) => cell.getAttribute('data-future') === 'true')).toHaveLength(4);
    expect(screen.getByTestId('activity-calendar').textContent).toContain('Active 0 of 14 days');
  });

  it('renders 0, 1 and 14 active days from the supplied day rows', () => {
    const { unmount } = renderCalendar({ activeDays: 0 });
    expect(screen.getByTestId('activity-calendar').textContent).toContain('Active 0 of 14 days');
    expect(cells().every((cell) => cell.getAttribute('data-intensity') === '0')).toBe(true);
    unmount();

    renderCalendar({
      activeDays: 1,
      days: days.map((day) => (day.date === '2026-12-08' ? { ...day, correct: 3 } : day)),
    });
    const today = cells().find((cell) => cell.getAttribute('data-today') === 'true');
    expect(today?.getAttribute('data-intensity')).toBe('1');
    expect(today?.getAttribute('aria-label')).toContain('3 answers');
    expect(screen.getByTestId('activity-calendar').textContent).toContain('Active 1 of 14 days');
    cleanup();

    renderCalendar({
      activeDays: 14,
      days: days.map((day) => ({ ...day, correct: 2 })),
    });
    expect(screen.getByTestId('activity-calendar').textContent).toContain('Active 14 of 14 days');
    const visible = cells().filter((cell) => cell.getAttribute('data-future') !== 'true');
    expect(visible).toHaveLength(10);
    expect(visible.every((cell) => Number(cell.getAttribute('data-intensity')) > 0)).toBe(true);
  });

  it('uses localized weekday letters and day labels in all four locales', () => {
    const expectedLetters = {
      'en-US': ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
      'es-ES': ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
      'fr-FR': ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
    } as const;
    const answerWord = {
      'en-US': '3 answers',
      'es-ES': '3 respuestas',
      'fr-FR': '3 réponses',
      'ar-SA': '3 إجابات',
    } as const;

    for (const locale of ['en-US', 'es-ES', 'fr-FR', 'ar-SA'] as const) {
      const { unmount } = renderCalendar({
        locale,
        activeDays: 1,
        labels: labels(locale),
        days: days.map((day) => (day.date === '2026-12-08' ? { ...day, correct: 3 } : day)),
      });

      const letters = Array.from(
        screen.getByTestId('activity-calendar-grid').querySelectorAll('[aria-hidden="true"]'),
      )
        .map((element) => element.textContent ?? '')
        .filter((text) => text.length <= 2);
      if (locale === 'ar-SA') {
        expect(letters.length).toBeGreaterThanOrEqual(7);
        expect(letters.slice(0, 7).join('')).toMatch(/[\u0600-\u06FF]/);
        expect(letters.slice(0, 7).join('')).not.toMatch(/[A-Za-z]/);
      } else {
        expect(letters.slice(0, 7)).toEqual(expectedLetters[locale]);
      }

      const todayLabel = cells()
        .find((cell) => cell.getAttribute('data-today') === 'true')
        ?.getAttribute('aria-label');
      expect(todayLabel?.endsWith(answerWord[locale])).toBe(true);
      expect(todayLabel).not.toMatch(/\bToday\b|days ago|Yes|No/);

      fireEvent.click(
        within(screen.getByTestId('activity-calendar')).getByRole('button', {
          name: chartLabels.showAsTable,
        }),
      );
      const table = screen.getByTestId('activity-calendar').querySelector('table');
      expect(table?.querySelectorAll('tbody tr')).toHaveLength(14);
      unmount();
    }
  });

  it('keeps the strip direction-aware for RTL', () => {
    renderCalendar({ locale: 'ar-SA', direction: 'rtl', labels: labels('ar-SA') });

    expect(screen.getByTestId('activity-calendar').getAttribute('dir')).toBe('rtl');
    // The grid itself relies on logical flow; no physical left/right classes.
    expect(screen.getByTestId('activity-calendar-grid').className).not.toMatch(/\b(left|right)-/);
  });

  it('falls back to one localized line when last14Days is missing', () => {
    renderCalendar({ days: undefined, locale: 'es-ES', labels: labels('es-ES') });

    expect(screen.getByTestId('activity-empty').textContent).toBe(
      'Practica algunas preguntas para empezar tu calendario de actividad.',
    );
    expect(screen.queryByTestId('activity-calendar-grid')).toBeNull();
    expect(screen.queryByTestId('activity-calendar')).toBeNull();
  });
});

describe('deriveActivityStreak', () => {
  it('counts consecutive active days ending today', () => {
    const active = days.map((day) => ({ ...day, correct: 1 }));
    expect(deriveActivityStreak(active, '2026-12-08')).toBe(14);
  });

  it('starts from yesterday when today is still quiet', () => {
    const active = days.map((day) => ({
      ...day,
      correct: day.date === '2026-12-08' ? 0 : 1,
    }));
    expect(deriveActivityStreak(active, '2026-12-08')).toBe(13);
  });

  it('returns zero for no activity, missing rows and an invalid date', () => {
    expect(deriveActivityStreak(days, '2026-12-08')).toBe(0);
    expect(deriveActivityStreak(undefined, '2026-12-08')).toBe(0);
    expect(deriveActivityStreak(days, 'not-a-date')).toBe(0);
  });
});

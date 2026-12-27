import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CalendarDays,
  Play,
  Settings2,
  X,
} from 'lucide-react';
import { Button, type ButtonVariant } from '../components/ui/Button';
import { CardFrame } from '../components/cards/CardFrame';
import { CardActionGrid } from '../components/cards/CardActionGrid';
import { ReasonChips } from '../components/cards/ReasonChips';
import { ActivityInProgressBanner } from '../components/cards/ActivityInProgressBanner';
import { ChatInput } from '../components/ChatInput';
import {
  EndedComposer,
  type EndedComposerSituation,
} from '../components/activity/EndedComposer';
import { ActivityExitButton } from '../components/activity/ActivityExitButton';
import { ActivityExitDialog } from '../components/activity/ActivityExitDialog';
import { PanelLayoutProvider } from '../components/panels/PanelLayoutProvider';
import type { PanelLayoutValue } from '../components/panels/panelLayoutContext';
import { PanelSection } from '../components/panels/PanelSection';
import { PanelSubsection } from '../components/panels/PanelSubsection';
import { PanelStack } from '../components/panels/PanelStack';
import { HelpPopover } from '../components/help/HelpPopover';
import { PrivacyModal } from '../components/PrivacyModal';
import { TermsModal } from '../components/TermsModal';
import AppLoadingOverlay from '../components/AppLoadingOverlay';

/**
 * Dev-only UI gallery (plan §9.1, Q8: custom dev-only route, no Storybook).
 *
 * Renders shared components from their real source with controls for theme,
 * locale, direction, content length and state. It is served only by Vite dev
 * at /gallery.html and is not an entry of the production build.
 *
 * Coverage by contract family:
 * - contract 1: card system (CardFrame, CardActionGrid, ReasonChips,
 *   ActivityInProgressBanner, Button).
 * - contract 2: composer and activity (ChatInput, EndedComposer,
 *   ActivityExitButton, ActivityExitDialog).
 * - contract 3: panel primitives (PanelLayoutProvider, PanelStack,
 *   PanelSection, PanelSubsection, HelpPopover).
 * - contract 4: overlays (PrivacyModal, TermsModal, AppLoadingOverlay,
 *   ActivityExitDialog).
 */

type Theme = 'light' | 'dark';
type Locale = 'en-US' | 'ar-SA' | 'es-ES' | 'fr-FR';
type Direction = 'auto' | 'ltr' | 'rtl';
type Length = 'short' | 'long';
type PreviewState = 'default' | 'busy' | 'disabled';
type OverlayName = 'exit' | 'privacy' | 'terms' | 'loading';

const LOCALES: Locale[] = ['en-US', 'ar-SA', 'es-ES', 'fr-FR'];
const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'tertiary', 'destructive'];
const SIZES = ['md', 'lg'] as const;
const MODES = ['standard', 'practice', 'study'] as const;
const SITUATIONS: EndedComposerSituation[] = [
  'interviewPaused',
  'interviewEnded',
  'interviewCompleted',
  'practiceEnded',
  'studyEnded',
  'chooseStart',
];
const OVERLAYS: Array<{ id: OverlayName; labelKey: string }> = [
  { id: 'exit', labelKey: 'workspace.activity.dialogPracticeTitle' },
  { id: 'privacy', labelKey: 'common:footer.privacyTitle' },
  { id: 'terms', labelKey: 'common:footer.termsTitle' },
  { id: 'loading', labelKey: 'conversation:loading.title' },
];

const noop = (): void => undefined;

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section data-gallery-section={id} className="mb-10">
      <h2 className="mb-4 text-lg font-bold text-deep-navy dark:text-gray-100">{title}</h2>
      {children}
    </section>
  );
}

function Preview({
  id,
  children,
  className = '',
}: {
  id: string;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <div
      data-gallery-preview={id}
      className={`rounded-2xl border border-immigo-gray-200 bg-star-white p-4 dark:border-gray-700 dark:bg-gray-800 ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function GalleryApp(): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const [theme, setTheme] = useState<Theme>('light');
  const [locale, setLocale] = useState<Locale>('en-US');
  const [direction, setDirection] = useState<Direction>('auto');
  const [length, setLength] = useState<Length>('short');
  const [previewState, setPreviewState] = useState<PreviewState>('default');
  const [openOverlay, setOpenOverlay] = useState<OverlayName>('exit');
  const [openKeys, setOpenKeys] = useState<Record<string, boolean>>({
    'gallery.section': true,
    'gallery.subsection': true,
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    void i18n.changeLanguage(locale);
  }, [i18n, locale]);

  const resolvedDirection: 'ltr' | 'rtl' = direction === 'auto'
    ? (locale === 'ar-SA' ? 'rtl' : 'ltr')
    : direction;
  const busy = previewState === 'busy';
  const disabled = previewState === 'disabled';

  const bodyText = length === 'short'
    ? t('workspace.center.subtitle')
    : [t('workspace.center.subtitle'), t('workspace.activity.pausedNotice'), t('workspace.center.subtitle')].join(' ');

  const sampleReason = useMemo(
    () => [
      { code: 'PROFILE_NEW_TO_CIVICS', params: {} },
      { code: 'GOAL_CALM', params: {} },
    ],
    [],
  );

  const layoutValue = useMemo<PanelLayoutValue>(() => ({
    deviceClass: 'desktop',
    isOpen: (key) => openKeys[key] ?? true,
    toggle: (key) => setOpenKeys((previous) => ({ ...previous, [key]: !(previous[key] ?? true) })),
    setOpen: (key, open) => setOpenKeys((previous) => ({ ...previous, [key]: open })),
  }), [openKeys]);

  const actionLabel = t('workspace.activity.continueMode', {
    mode: t('workspace.activity.modePractice'),
  });

  const cardActions = [
    { id: 'continue', label: actionLabel, onClick: noop, variant: 'primary' as const, busy, disabled },
    {
      id: 'end',
      label: t('workspace.activity.endMode', { mode: t('workspace.activity.modePractice') }),
      onClick: noop,
      variant: 'secondary' as const,
      disabled,
    },
    { id: 'exit', label: t('workspace.activity.exit'), onClick: noop, variant: 'tertiary' as const, disabled },
    { id: 'keep', label: t('workspace.activity.keepGoing'), onClick: noop, variant: 'destructive' as const, disabled },
  ];

  return (
    <div className="min-h-screen bg-immigo-gray-50 p-6 text-deep-navy dark:bg-gray-900 dark:text-gray-100">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">ImmiGO UI gallery (dev only)</h1>
        <p className="mt-1 text-sm text-immigo-gray-600 dark:text-gray-300">
          /gallery.html — shared components rendered from their real source. Not shipped in dist.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col text-xs font-semibold">
            Theme
            <select
              data-gallery-control="theme"
              value={theme}
              onChange={(event) => setTheme(event.target.value as Theme)}
              className="mt-1 rounded-lg border border-immigo-gray-300 bg-star-white px-2 py-1 text-sm text-deep-navy dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="light">light</option>
              <option value="dark">dark</option>
            </select>
          </label>
          <label className="flex flex-col text-xs font-semibold">
            Locale
            <select
              data-gallery-control="locale"
              value={locale}
              onChange={(event) => setLocale(event.target.value as Locale)}
              className="mt-1 rounded-lg border border-immigo-gray-300 bg-star-white px-2 py-1 text-sm text-deep-navy dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              {LOCALES.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-xs font-semibold">
            Direction
            <select
              data-gallery-control="direction"
              value={direction}
              onChange={(event) => setDirection(event.target.value as Direction)}
              className="mt-1 rounded-lg border border-immigo-gray-300 bg-star-white px-2 py-1 text-sm text-deep-navy dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="auto">auto</option>
              <option value="ltr">ltr</option>
              <option value="rtl">rtl</option>
            </select>
          </label>
          <label className="flex flex-col text-xs font-semibold">
            Content length
            <select
              data-gallery-control="content-length"
              value={length}
              onChange={(event) => setLength(event.target.value as Length)}
              className="mt-1 rounded-lg border border-immigo-gray-300 bg-star-white px-2 py-1 text-sm text-deep-navy dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="short">short</option>
              <option value="long">long</option>
            </select>
          </label>
          <label className="flex flex-col text-xs font-semibold">
            State
            <select
              data-gallery-control="state"
              value={previewState}
              onChange={(event) => setPreviewState(event.target.value as PreviewState)}
              className="mt-1 rounded-lg border border-immigo-gray-300 bg-star-white px-2 py-1 text-sm text-deep-navy dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="default">default</option>
              <option value="busy">busy</option>
              <option value="disabled">disabled</option>
            </select>
          </label>
        </div>
      </header>

      <main dir={resolvedDirection}>
        <Section id="primitives" title="Shared primitives">
          <div className="flex flex-wrap gap-3">
            {VARIANTS.map((variant) => SIZES.map((size) => (
              <Button
                key={`${variant}-${size}`}
                type="button"
                variant={variant}
                size={size}
                busy={busy}
                disabled={disabled}
                onClick={noop}
              >
                <span className="min-w-0">{actionLabel}</span>
              </Button>
            )))}
          </div>
        </Section>

        <Section id="cards" title="Card system — contract 1: card system">
          <div className="grid gap-4 lg:grid-cols-2">
            <Preview id="card-frame" className="h-[420px]">
              <CardFrame
                id="gallery-card"
                eyebrow={t('workspace.activity.modePractice')}
                title={t('workspace.activity.inProgressTitle', { mode: t('workspace.activity.modePractice') })}
                subtitle={t('workspace.center.subtitle')}
                dir={resolvedDirection}
                tone="brief"
                icon={Play}
                dismiss={{ label: t('common:close'), onDismiss: noop }}
                details={<p>{bodyText}</p>}
                footer={<CardActionGrid actions={cardActions} />}
              >
                <p>{bodyText}</p>
                <ReasonChips reasons={sampleReason} />
              </CardFrame>
            </Preview>
            <Preview id="card-resume" className="h-[420px]">
              <CardFrame
                id="gallery-card-resume"
                eyebrow={t('workspace.activity.modeStandard')}
                title={t('workspace.center.title')}
                dir={resolvedDirection}
                tone="resume"
                icon={CalendarDays}
                footer={(
                  <CardActionGrid
                    actions={cardActions.slice(0, 3)}
                    singleColumn={length === 'long'}
                  />
                )}
              >
                <p>{bodyText}</p>
              </CardFrame>
            </Preview>
            <Preview id="card-report" className="h-[420px]">
              <CardFrame
                id="gallery-card-report"
                eyebrow={t('workspace.activity.modeStudy')}
                title={t('workspace.activity.inProgressTitle', { mode: t('workspace.activity.modeStudy') })}
                dir={resolvedDirection}
                tone="report"
                icon={Settings2}
              >
                <p>{bodyText}</p>
              </CardFrame>
            </Preview>
            <Preview id="activity-banner" className="h-[420px]">
              <ActivityInProgressBanner
                payload={{
                  activityId: 'gallery',
                  mode: 'practice',
                  focusCategoryIds: [],
                  answered: 2,
                  lastActivityAt: new Date().toISOString(),
                }}
                onContinue={noop}
                onEnd={noop}
              />
            </Preview>
          </div>
        </Section>

        <Section id="composer" title="Composer and activity — contract 2: composer and activity">
          <div className="grid gap-4 lg:grid-cols-2">
            <Preview id="chat-input">
              <ChatInput onSendMessage={noop} disabled={disabled} />
            </Preview>
            <Preview id="ended-composer" className="space-y-2">
              {SITUATIONS.map((situation) => (
                <EndedComposer key={situation} situation={situation} />
              ))}
            </Preview>
            <Preview id="exit-button" className="flex flex-wrap items-center gap-6">
              {MODES.map((mode) => (
                <div key={mode} className="flex items-center gap-2">
                  <ActivityExitButton
                    mode={mode}
                    disabled={busy}
                    progress={mode === 'practice' ? { done: 3, total: 10 } : null}
                    onExit={noop}
                  />
                  <span className="text-xs">{t(`workspace.activity.mode${mode[0].toUpperCase()}${mode.slice(1)}`)}</span>
                </div>
              ))}
            </Preview>
          </div>
        </Section>

        <Section id="panels" title="Panel primitives — contract 3: panel primitives">
          <PanelLayoutProvider value={layoutValue}>
            <div className="max-w-xl">
              <PanelStack>
                <PanelSection
                  layoutKey="gallery.section"
                  title={t('common:help.title')}
                  iconKey="right.controls"
                  help={{
                    label: t('common:help.title'),
                    title: t('common:help.heroTitle'),
                    structured: { purpose: t('common:help.heroDescription') },
                  }}
                >
                  <p className="mb-2 text-sm">{bodyText}</p>
                  <PanelSubsection
                    layoutKey="gallery.subsection"
                    title={t('workspace.center.title')}
                    iconKey="left.performance"
                  >
                    <p className="mb-2 text-sm">{bodyText}</p>
                    <HelpPopover
                      label={t('common:help.title')}
                      title={t('common:help.heroTitle')}
                      structured={{ purpose: t('common:help.heroDescription') }}
                    />
                  </PanelSubsection>
                </PanelSection>
                <PanelSection
                  layoutKey="gallery.section.second"
                  title={t('workspace.center.title')}
                  iconKey="left.dailyReports"
                >
                  <p className="text-sm">{bodyText}</p>
                </PanelSection>
              </PanelStack>
            </div>
          </PanelLayoutProvider>
        </Section>

        <Section id="overlays" title="Overlays — contract 4: overlays">
          <div className="mb-3 flex flex-wrap gap-2">
            {OVERLAYS.map((overlay) => (
              <Button
                key={overlay.id}
                type="button"
                variant={openOverlay === overlay.id ? 'primary' : 'secondary'}
                size="lg"
                onClick={() => setOpenOverlay(overlay.id)}
              >
                <span className="min-w-0">{t(overlay.labelKey)}</span>
              </Button>
            ))}
          </div>
          <div
            data-gallery-preview="overlay-stage"
            className="relative h-[460px] overflow-hidden rounded-2xl border border-immigo-gray-200 bg-immigo-gray-50 dark:border-gray-700 dark:bg-gray-900"
            style={{ transform: 'translateZ(0)' }}
          >
            {openOverlay === 'privacy' && <PrivacyModal onClose={noop} />}
            {openOverlay === 'terms' && <TermsModal onClose={noop} />}
            {openOverlay === 'loading' && <AppLoadingOverlay isLoading />}
            {openOverlay === 'exit' && (
              <ActivityExitDialog
                title={t('workspace.activity.dialogPracticeTitle')}
                body={t('workspace.activity.dialogPracticeBody')}
                confirmLabel={t('workspace.activity.endPractice')}
                cancelLabel={t('workspace.activity.keepGoing')}
                variant="destructive"
                busy={busy}
                onConfirm={noop}
                onCancel={noop}
              />
            )}
          </div>
        </Section>
      </main>

      <footer className="mt-8 flex items-center gap-2 text-xs text-immigo-gray-500">
        <ArrowLeft size={14} aria-hidden="true" />
        <X size={14} aria-hidden="true" />
        <span>Dev-only gallery. See docs/ui-spec/07-visual-qa.md.</span>
      </footer>
    </div>
  );
}

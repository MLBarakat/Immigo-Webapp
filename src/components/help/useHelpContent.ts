import { useTranslation } from 'react-i18next';
import type { PanelHelp } from '../panels/PanelDisclosure';
import type { HelpPopoverOption } from './HelpPopover';

/** Help content ids. Each has aboutLabel, title, purpose, whenToUse, goodToKnow and optional options in every locale. */
export type HelpContentId =
  | 'performance'
  | 'knowledgeBank'
  | 'recommendedNextStep'
  | 'learningModes'
  | 'learningProfile'
  | 'learningGoals';

/** Structured help for a panel header, read from workspace.help.content.<id> in the active locale. */
export function usePanelHelp(id: HelpContentId): PanelHelp {
  const { t } = useTranslation('conversation');
  const base = `workspace.help.content.${id}`;
  const options = t(`${base}.options`, { returnObjects: true, defaultValue: [] }) as HelpPopoverOption[];
  return {
    label: t(`${base}.aboutLabel`),
    title: t(`${base}.title`),
    structured: {
      purpose: t(`${base}.purpose`),
      options: Array.isArray(options) && options.length > 0 ? options : undefined,
      whenToUse: t(`${base}.whenToUse`),
      goodToKnow: t(`${base}.goodToKnow`),
    },
  };
}

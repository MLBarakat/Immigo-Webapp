import {
  Activity,
  BarChart2,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Clapperboard,
  Compass,
  Crosshair,
  Flag,
  GraduationCap,
  Landmark,
  Layout,
  Layers,
  Library,
  List,
  Medal,
  History,
  Route,
  Tags,
  TrendingUp,
  Wrench,
  SlidersHorizontal,
  Sunrise,
  Target,
  User,
  ClipboardCheck,
} from 'lucide-react';

/**
 * Identity icons — one distinct lucide glyph per named surface. These must be
 * globally unique so that panels, subsections, cards, features and nav items
 * are never ambiguous by icon alone. Imported ONLY by this registry; components
 * reference `IDENTITY_ICONS.<key>`.
 */
export const IDENTITY_ICONS = {
  // Left panel sections (§3.1)
  'left.panel': BookOpen,
  'left.performance': BarChart2,
  'left.sessionAnalytics': Activity,
  'left.progress': TrendingUp,
  'left.questionMastery': Layers,
  'left.dailyReports': CalendarDays,
  'left.knowledgeBank': Landmark,
  'left.studyBank': GraduationCap,
  'left.officialMedia': Clapperboard,

  // Right panel sections (§3.1)
  'right.panel': Layout,
  'right.recommendedNextStep': Compass,
  'right.learningModes': SlidersHorizontal,
  'right.learnHow': Route,
  'right.questionBank': Library,
  'right.learningProfile': User,
  'right.learningGoals': Target,
  'right.focusAreas': Tags,
  'right.weeklyGoal': CalendarCheck,
  'right.controls': Wrench,

  // Cards (§3.1)
  'card.dailyBrief': Sunrise,
  'card.resume': History,
  'card.interviewReport': ClipboardCheck,

  // Report / mastery / focus (§3.3)
  'mastery.weakest': Flag,
  'report.strengths': Medal,
  'report.focusAreas': List,
  'focus.onboarding': Crosshair,
} as const;

/**
 * Utility/action glyphs that intentionally repeat because the same action must
 * look the same everywhere. Components may import these directly from
 * `lucide-react`; they are NOT part of IDENTITY_ICONS.
 */
export const UTILITY_ICONS: readonly string[] = [
  'X',
  'ChevronDown',
  'ChevronUp',
  'ChevronLeft',
  'ChevronRight',
  'Download',
  'Send',
  'Trash2',
  'Check',
  'Loader2',
  'Search',
  'Eye',
  'EyeOff',
  'ExternalLink',
  'Menu',
  'Bell',
  'Settings',
  'LogOut',
  'Mail',
  'Share2',
  'Play',
  'Mic',
  'MicOff',
  'RefreshCw',
  'Square',
  'Volume2',
  'Headphones',
  'ArrowLeft',
  'ArrowRight',
  'AlertTriangle',
  'CircleHelp',
  'LifeBuoy',
  'CreditCard',
  'Plus',
  'Minus',
  'Sparkles',
  'MessageSquare',
] as const;

export type IdentityKey = keyof typeof IDENTITY_ICONS;

/** Assert every identity icon value is a distinct component. */
export function assertIdentityIconsUnique(): void {
  const values = Object.values(IDENTITY_ICONS);
  const seen = new Set<typeof values[number]>();
  for (const icon of values) {
    if (seen.has(icon)) {
      throw new Error(`Duplicate identity icon in registry: ${String(icon)}`);
    }
    seen.add(icon);
  }
}

/** True when `key` is a registered layout/section identity. */
export function isIdentityKey(key: string): key is IdentityKey {
  return key in IDENTITY_ICONS;
}

/**
 * NAVIGATION: six sections, Home · Play · Learn · Train · Study · Progress, plus Settings in the title bar.
 * Nothing is locked: every destination is one or two clicks from anywhere, at 900 px.
 *
 * A destination ("leaf") is what main.ts renders; a section is what the bar highlights.
 *
 *  - Home       the launcher: bankroll, standing, the one suggestion, recent hands, and the leak summary
 *  - Play       the tables and their panels (the assessment block, the variance explainer) and the planner
 *  - Learn      the lessons
 *  - Train      the drill hub
 *  - Study      Charts · Equity · Ranges (reference tools)
 *  - Progress   Progress · Hands (the mastery bars, and the session record with hand review)
 *
 * Pure data, no DOM: tests/unit/nav.test.ts checks it.
 */

export type Section = 'home' | 'play' | 'learn' | 'train' | 'study' | 'progress';

export type Leaf =
  | 'home'
  | 'play'
  | 'learn'
  | 'train'
  // Study
  | 'chart-bank'
  | 'equity'
  | 'ranges'
  // Progress
  | 'progress'
  | 'hands'
  // The title bar
  | 'settings';

export const SECTIONS: readonly { id: Section; label: string; testid: string; leaf: Leaf }[] = [
  { id: 'home', label: 'Home', testid: 'tab-home', leaf: 'home' },
  { id: 'play', label: 'Play', testid: 'tab-play', leaf: 'play' },
  { id: 'learn', label: 'Learn', testid: 'tab-learn', leaf: 'learn' },
  { id: 'train', label: 'Train', testid: 'tab-train', leaf: 'train' },
  { id: 'study', label: 'Study', testid: 'tab-study', leaf: 'chart-bank' },
  { id: 'progress', label: 'Progress', testid: 'tab-progress', leaf: 'progress' },
];

/** Dividers before these: play · practice · you. */
export const SECTION_GROUP_STARTS: ReadonlySet<Section> = new Set<Section>(['learn', 'progress']);

export interface SubNavItem {
  readonly leaf: Leaf;
  readonly label: string;
  readonly testid: string;
}

export const STUDY_NAV: readonly SubNavItem[] = [
  { leaf: 'chart-bank', label: 'Charts', testid: 'tab-chart-bank' },
  { leaf: 'equity', label: 'Equity', testid: 'tab-equity' },
  { leaf: 'ranges', label: 'Ranges', testid: 'tab-ranges' },
];

export const PROGRESS_NAV: readonly SubNavItem[] = [
  { leaf: 'progress', label: 'Mastery', testid: 'tab-mastery' },
  { leaf: 'hands', label: 'Hands', testid: 'tab-hands' },
];

/** The section a leaf lives in (null: the title bar's Settings, which highlights no section). */
export function sectionOf(leaf: Leaf): Section | null {
  if (leaf === 'settings') return null;
  if (STUDY_NAV.some((i) => i.leaf === leaf)) return 'study';
  if (PROGRESS_NAV.some((i) => i.leaf === leaf)) return 'progress';
  return leaf as Section;
}

/** The sub-nav a leaf's screen carries, or null. */
export function subNavOf(leaf: Leaf): readonly SubNavItem[] | null {
  const s = sectionOf(leaf);
  return s === 'study' ? STUDY_NAV : s === 'progress' ? PROGRESS_NAV : null;
}

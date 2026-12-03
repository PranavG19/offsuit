import type { HandRecord, SessionState, SessionSummary } from '../../core/session.js';
import { DEFAULT_BANKROLL } from '../../core/session.js';
import type { Suggestion } from '../../core/recommend.js';
import { renderCard } from '../components/card.js';
import { renderRecommendation, type RecommendationHandlers } from '../components/recommendation.js';
import { bookIcon, chevron, iconTile, spadeIcon, targetIcon } from '../components/glyphs.js';
const RECENT_LIMIT = 5;

export function renderHome(opts: {
  session: SessionState;
  /**
   * The learner's STANDING (Depth): the table depth earned from decision quality, never chips
   * (PRODUCT-SPEC v2.1 amendment, scoped to this Play surface). Rendered beside the bankroll as a peer
   * headline so it costs zero net height on the 640px-exact home. Absent when the caller has not wired it.
   * `form` is the SEPARATE live reading (settling/sharp/warming up/rusty) — a bad run shows up here, never
   * as a demotion of the ratcheted depth.
   */
  standing?: { depth: number; label: string; form?: string };
  onNewSession: () => void;
  /** Shortcuts to the drill hub and the lessons. Absent: no row. */
  onOpenTrain?: () => void;
  onOpenLearn?: () => void;
  onOpenHand?: (handNumber: number) => void;
  /**
   * N2's single suggestion, already computed by core. Home does NOT rank anything — the launcher
   * renders what the recommender decided, so the "never a queue" rule cannot be broken here.
   * Absent (undefined) means the caller has no recommender wired; null means nothing is owed.
   */
  recommendation?: { suggestion: Suggestion | null; askPreference: boolean };
  recommendationHandlers?: RecommendationHandlers;
  /** The second column: what the hand log says so far (the stats and the costliest leaks). */
  side?: readonly HTMLElement[];
}): HTMLElement {
  const root = document.createElement('div');
  root.className = 'home-screen';
  root.dataset.testid = 'home-screen';

  // The launcher column (headline, suggestion, the launch rows, recent hands); `side` takes the second
  // column. Order inside the column is the order the rest of the suite drives.
  const col = document.createElement('div');
  col.className = 'home-col';
  root.appendChild(col);

  col.appendChild(renderHeadline(opts.session.bankroll, opts.standing));

  /*
   * FIRST, ABOVE THE SESSION BUTTON. N5 calls Home "a launcher, not a surface", and the one thing a
   * launcher owes is what to launch — so the suggestion comes before the generic New session card
   * rather than under the hand history where it would be a footnote.
   */
  if (opts.recommendation && opts.recommendationHandlers) {
    col.appendChild(
      renderRecommendation({
        suggestion: opts.recommendation.suggestion,
        askPreference: opts.recommendation.askPreference,
        handlers: opts.recommendationHandlers,
      }),
    );
  }

  const launch = document.createElement('div');
  launch.className = 'g-group home-launch';
  launch.appendChild(renderNewSessionCard(opts.onNewSession));
  if (opts.onOpenTrain) launch.appendChild(launchRow('home-train', targetIcon(), 'Drill a spot', 'Scenario spots, poker math, hand reading and charts', opts.onOpenTrain));
  if (opts.onOpenLearn) launch.appendChild(launchRow('home-learn', bookIcon(), 'Take a lesson', 'Short lessons from the rules up to range play', opts.onOpenLearn));
  col.appendChild(launch);
  col.appendChild(renderRecentHands(opts.session.hands, opts.onOpenHand));

  const side = document.createElement('div');
  side.className = 'home-side';
  root.appendChild(side);
  for (const el of opts.side ?? []) side.appendChild(el);

  return root;
}

/**
 * The headline row: bankroll on the left, and (when wired) the earned STANDING beside it. A horizontal
 * row so the standing sits in the column's otherwise-empty right side and adds ZERO vertical height —
 * home is 640px-exact at the minimum window (session-plan.spec test 17), so a stacked block would grow a
 * page scrollbar. The row's height is the taller child (the 64px bankroll), which the standing never
 * exceeds. The standing is deliberately quiet: a small label + depth, NOT a big competing number, and it
 * is never mint (mint stays reserved for win% / gate / winner / pot-odds).
 */
function renderHeadline(bankroll: number, standing?: { depth: number; label: string; form?: string }): HTMLElement {
  const row = document.createElement('div');
  row.className = 'home-headline';
  row.appendChild(renderBankroll(bankroll));
  if (standing) row.appendChild(renderStanding(standing));
  return row;
}

function renderStanding(standing: { depth: number; label: string; form?: string }): HTMLElement {
  const block = document.createElement('div');
  block.className = 'home-standing g-stat';
  block.dataset.testid = 'home-standing';
  block.dataset.depth = String(standing.depth);

  const value = document.createElement('div');
  value.className = 'home-standing-value t-head';
  value.dataset.testid = 'home-standing-label';
  value.textContent = standing.label;
  block.appendChild(value);

  const caption = document.createElement('div');
  caption.className = 'stat-label g-label';
  caption.dataset.testid = 'home-standing-caption';
  // The caption carries the SEPARATE live "current form" reading when there is one to show — a bad run
  // surfaces HERE, never as a demotion of the ratcheted depth above. 'settling' means "not enough to say"
  // yet, so it falls back to a caption that depends on WHY there is nothing to say:
  //  - Calibrating (depth 0, no earned depth): point the learner at the ONE thing that moves the standing
  //    — an assessment block (both depth and form read only session.assessments). Without this the word
  //    "Calibrating" is a dead end: a casual player never learns how to leave it. The pointer is short
  //    ("Run an assessment", shorter than the "Calibrating" value above it, so it adds no width) and
  //    BANNED_PHRASINGS-clean (no rank/level/percentile word).
  //  - A real depth but a still-settling form: the neutral "Standing".
  // All form words (sharp/warming up/rusty) are also ban-clean.
  const form = standing.form;
  const showsForm = form != null && form !== 'settling';
  const calibrating = standing.depth === 0;
  caption.textContent = showsForm
    ? (form as string)
    : calibrating
      ? 'Run an assessment'
      : 'Standing';
  if (showsForm) caption.dataset.form = form as string;
  if (calibrating && !showsForm) caption.dataset.calibrating = 'true';
  block.appendChild(caption);

  return block;
}

function renderBankroll(bankroll: number): HTMLElement {
  const block = document.createElement('div');
  block.className = 'home-bankroll g-stat';

  const line = document.createElement('div');
  line.className = 'home-bankroll-line';
  const value = document.createElement('span');
  const rounded = Math.round(bankroll);
  // The figure is a balance, so it is neutral ink (colour role map: mint is never a balance). The win/
  // loss reading the headline owes (a -5000 bankroll must not read as plain white next to red rows) is
  // the delta beside it, in the same mint/coral as the hand rows below.
  const direction = rounded > DEFAULT_BANKROLL ? 'net-up' : rounded < DEFAULT_BANKROLL ? 'net-down' : 'net-flat';
  value.className = 'bankroll t-hero';
  value.dataset.testid = 'bankroll';
  value.dataset.direction = direction;
  // Plain digits, no separators: the e2e suite parses this text as a number.
  value.textContent = String(rounded);
  line.appendChild(value);

  const change = rounded - DEFAULT_BANKROLL;
  if (change !== 0) {
    const delta = document.createElement('span');
    delta.className = `bankroll-delta ${direction}`;
    delta.dataset.testid = 'bankroll-delta';
    delta.textContent = formatNet(change);
    delta.setAttribute('aria-label', `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} from the start`);
    line.appendChild(delta);
  }
  block.appendChild(line);

  const label = document.createElement('div');
  label.className = 'stat-label g-label';
  label.textContent = 'Bankroll';
  block.appendChild(label);

  return block;
}

/** A launcher row: icon tile, title over a one-line caption, trailing chevron. */
export function launchRow(testid: string, icon: SVGSVGElement, title: string, meta: string, onClick: () => void): HTMLElement {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'g-row session-card';
  row.dataset.testid = testid;
  row.addEventListener('click', onClick);

  const text = document.createElement('span');
  text.className = 'session-card-text';
  const t = document.createElement('span');
  t.className = 'session-card-title t-head';
  t.textContent = title;
  const m = document.createElement('span');
  m.className = 'session-card-meta g-caption';
  m.textContent = meta;
  text.append(t, m);

  row.append(iconTile(icon), text, chevron());
  return row;
}

export function renderNewSessionCard(onNewSession: () => void): HTMLElement {
  return launchRow('new-hand', spadeIcon(), 'New session', 'Sit down and play a hand with the coach watching', onNewSession);
}

function renderRecentHands(
  hands: HandRecord[],
  onOpenHand?: (handNumber: number) => void,
): HTMLElement {
  const section = document.createElement('section');
  section.className = 'home-recent';

  // A title-case section label (not the old uppercase eyebrow), on the shared 12/500 label role.
  const heading = document.createElement('div');
  heading.className = 'stat-label g-label';
  heading.textContent = 'Recent hands';
  section.appendChild(heading);

  const recent = hands.slice(-RECENT_LIMIT).reverse();
  if (recent.length === 0) {
    section.appendChild(renderEmptyState());
    return section;
  }

  const list = document.createElement('div');
  list.className = 'hand-list g-group';
  for (const hand of recent) {
    list.appendChild(renderHandRow(hand, onOpenHand));
  }
  section.appendChild(list);

  return section;
}

function renderEmptyState(): HTMLElement {
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  empty.dataset.testid = 'recent-empty';

  const title = document.createElement('div');
  title.className = 'empty-state-title';
  title.textContent = 'No hands yet';
  empty.appendChild(title);

  const body = document.createElement('div');
  body.className = 'empty-state-body';
  body.textContent = 'Start a session and every hand you play shows up here.';
  empty.appendChild(body);

  return empty;
}

function renderHandRow(hand: HandRecord, onOpenHand?: (handNumber: number) => void): HTMLElement {
  const row = document.createElement(onOpenHand ? 'button' : 'div');
  row.className = 'list-row hand-row';
  row.dataset.testid = 'hand-row';
  row.dataset.hand = String(hand.handNumber);
  if (row instanceof HTMLButtonElement) {
    row.type = 'button';
    row.addEventListener('click', () => onOpenHand?.(hand.handNumber));
  }

  const number = document.createElement('span');
  number.className = 'hand-number g-num';
  number.textContent = `#${hand.handNumber}`;
  row.appendChild(number);

  const cards = document.createElement('span');
  cards.className = 'hand-cards g-mini';
  for (const card of hand.hole) {
    cards.appendChild(renderCard(card, { small: true }));
  }
  row.appendChild(cards);

  const net = document.createElement('span');
  net.className = 'hand-net g-num ' + netClass(hand.net);
  net.textContent = formatNet(hand.net);
  row.appendChild(net);

  // Rows that open read as openable.
  if (onOpenHand) row.appendChild(chevron());

  return row;
}

/**
 * A break-even hand is neither a win nor a loss. Folding the button preflop nets exactly 0, which
 * is the most common outcome a disciplined beginner produces — rendering it as a mint "+0" told
 * them they had won something, and it is the one number on this list they must read as neutral.
 */
function netClass(net: number): string {
  const rounded = Math.round(net);
  if (rounded < 0) return 'net-down';
  if (rounded === 0) return 'net-flat';
  return 'net-up';
}

/** Signed, with the true minus sign (U+2212): it sets at the width of the plus in tabular figures. */
function formatNet(net: number): string {
  const rounded = Math.round(net);
  if (rounded === 0) return '0';
  return rounded < 0 ? `\u2212${-rounded}` : `+${rounded}`;
}

/**
 * Home's second column: what the hand log says so far. Four figures and the costliest leaks, all read
 * from the session summary (computeStats). A fresh profile gets an empty state, never a zero dressed
 * as a result.
 */
export function renderHomeSide(summary: SessionSummary, onOpenLeaks: () => void): HTMLElement {
  const card = document.createElement('section');
  card.className = 'home-game';
  card.dataset.testid = 'home-game';

  const heading = document.createElement('div');
  heading.className = 'stat-label g-label';
  heading.textContent = 'Your game so far';
  card.appendChild(heading);

  if (summary.handsPlayed === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state home-game-empty';
    empty.dataset.testid = 'home-game-empty';
    const title = document.createElement('div');
    title.className = 'empty-state-title';
    title.textContent = 'Nothing graded yet';
    const body = document.createElement('div');
    body.className = 'empty-state-body';
    body.textContent = 'Play a few hands. Every decision is graded, and the ones that cost you the most show up here.';
    empty.append(title, body);
    card.appendChild(empty);
    return card;
  }

  const stats = document.createElement('div');
  stats.className = 'home-game-stats';
  const stat = (label: string, value: string, testid: string): void => {
    const block = document.createElement('div');
    block.className = 'home-game-stat';
    const v = document.createElement('div');
    v.className = 'home-game-value g-num';
    v.dataset.testid = testid;
    v.textContent = value;
    const l = document.createElement('div');
    l.className = 'g-caption';
    l.textContent = label;
    block.append(v, l);
    stats.appendChild(block);
  };
  stat('Hands', String(summary.handsPlayed), 'home-game-hands');
  stat('VPIP', `${Math.round(summary.vpip)}%`, 'home-game-vpip');
  stat('PFR', `${Math.round(summary.pfr)}%`, 'home-game-pfr');
  stat('EV lost', `${summary.evLossBb.toFixed(1)} bb`, 'home-game-ev');
  card.appendChild(stats);

  const leaks = [...summary.leaks].sort((a, b) => b.costBb - a.costBb).slice(0, 4);
  const leakHeading = document.createElement('div');
  leakHeading.className = 'stat-label g-label home-leaks-heading';
  leakHeading.textContent = 'Costliest leaks';
  card.appendChild(leakHeading);
  if (leaks.length === 0) {
    const none = document.createElement('p');
    none.className = 'g-caption home-leaks-none';
    none.textContent = 'No costly decisions on file. Keep playing.';
    card.appendChild(none);
    return card;
  }
  const top = leaks[0].costBb || 1;
  const list = document.createElement('div');
  list.className = 'home-leaks';
  list.dataset.testid = 'home-leaks';
  for (const leak of leaks) {
    const row = document.createElement('div');
    row.className = 'home-leak';
    row.dataset.testid = 'home-leak';
    const name = document.createElement('span');
    name.className = 'home-leak-name';
    name.textContent = leak.principle;
    const cost = document.createElement('span');
    cost.className = 'home-leak-cost g-num';
    cost.textContent = `${leak.costBb.toFixed(1)} bb`;
    const count = document.createElement('span');
    count.className = 'home-leak-count g-caption';
    count.textContent = `${leak.count}×`;
    const bar = document.createElement('span');
    bar.className = 'home-leak-bar';
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--f', String(Math.max(0.04, leak.costBb / top)));
    row.append(name, count, cost, bar);
    list.appendChild(row);
  }
  card.appendChild(list);

  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'pill quiet sm home-leaks-open';
  open.dataset.testid = 'home-open-leaks';
  open.textContent = 'Repair a leak';
  open.addEventListener('click', onOpenLeaks);
  card.appendChild(open);
  return card;
}

import type { SessionPlan } from '../../core/sessionPlan.js';
import type { SessionState } from '../../core/session.js';
import { renderSessionPlanner } from './sessionPlan.js';
import { launchRow, renderNewSessionCard } from './home.js';
import { spadeIcon } from '../components/glyphs.js';

/**
 * PLAY: where a sitting starts when no table is up. The launch rows (a free table, a 6-max table, the
 * assessment block) and the session planner. A live table, the assessment and the variance explainer all
 * render in this section instead.
 */
export function renderPlay(opts: {
  session: SessionState;
  onNewSession: () => void;
  /** A 6-max table: five opponents, the same free table otherwise. */
  onNewSixMax: () => void;
  onStartPlanned: (plan: SessionPlan) => void;
  onStartAssessment: () => void;
}): HTMLElement {
  const root = document.createElement('div');
  root.className = 'home-screen play-screen';
  root.dataset.testid = 'play-screen';

  const col = document.createElement('div');
  col.className = 'home-col';
  const h = document.createElement('h1');
  h.className = 't-t2 flush';
  h.textContent = 'Play';
  const sub = document.createElement('p');
  sub.className = 'g-sub flush';
  sub.textContent = 'Every table is graded on the decisions, never the chips. Nothing here is locked.';
  const launch = document.createElement('div');
  launch.className = 'g-group home-launch';
  launch.append(
    renderNewSessionCard(opts.onNewSession),
    launchRow('play-six-max', spadeIcon(), '6-max table', 'Five opponents, UTG round to the big blind', opts.onNewSixMax),
    launchRow('play-assessment', spadeIcon(), 'Assessment block', 'Thirty spots with the feedback held to the end', opts.onStartAssessment),
  );
  col.append(h, sub, launch);
  root.appendChild(col);

  const side = document.createElement('div');
  side.className = 'home-side';
  side.appendChild(
    renderSessionPlanner({
      onStart: opts.onStartPlanned,
      interleavingSpots: opts.session.interleavingSpots,
    }),
  );
  root.appendChild(side);
  return root;
}

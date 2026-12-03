import './styles.css';
import './styles-panels.css';
import './styles-screens.css';
import './styles-settings.css';
import './styles-glass.css';
import './styles-shell.css';
import './styles-polish.css';
import {
  deserialize,
  rebuy,
  recordAnomalyResponse,
  recordChartAnswer,
  recordGifts,
  recordFadingEvents,
  recordHand,
  recordAssessment,
  recordInterleaveSpot,
  recordLexiconAttempt,
  recordPrediction,
  recordPuzzleResult,
  saveRange,
  deleteRange,
  serialize,
  setCoachedMode,
  setSoundCues,
} from '../core/session.js';
import type { HandRecord, SessionState } from '../core/session.js';
import type { SavedRange } from '../core/rangeEditor.js';
import type { LexiconAttempt } from '../core/lexicon.js';
import type { FadingEvent } from '../core/fading.js';
import type { GiftEntry } from '../core/giftLedger.js';
import type { Confidence, PredictOutcome } from '../core/predict.js';
import {
  accept as acceptSuggestion,
  decline as declineSuggestion,
  prefer as preferSource,
  recommend,
  shouldAskPreference,
  type Source,
  type Suggestion,
} from '../core/recommend.js';
import { computeStats } from '../core/session.js';
import { reachWeightedLoss } from '../core/rw.js';
import { REFERENCE_REACH, classDecisionsFor, type GradedDecision } from '../core/reachRef.js';
import { createSoundPlayer } from './sound.js';
import { attachThumb } from './components/thumb.js';
import { gearIcon, spadeIcon } from './components/glyphs.js';
import { renderHome, renderHomeSide } from './screens/home.js';
import { renderProfile } from './screens/profile.js';
import { renderCareer } from './screens/career.js';
import { careerRecord, type CareerInput } from '../core/career.js';
import { systemDayKeyOf } from '../core/localDay.js';
import { renderProgressScreen } from './screens/progress.js';
import { decisionRecordsFromHands, type KcEvidence } from '../core/progress.js';
import { standing, currentForm, puzzleCoverage, depthLabel, depthToStack, affordableStack, type Depth, type FormState } from '../core/standing.js';
import { SCENARIOS } from '../core/puzzleScenarios.js';
import { renderLessonScreen } from './screens/lesson.js';
import { renderPuzzleScreen } from './screens/puzzle.js';
import { renderContrastScreen } from './screens/contrast.js';
import { renderCharts } from './screens/charts.js';
import { renderChartBank } from './screens/chartBank.js';
import { renderEquityCalculator } from './screens/equityCalculator.js';
import { renderRangeEditor } from './screens/rangeEditor.js';
import { renderDrillScreen } from './screens/drill.js';
import { renderHandReadingDrill } from './screens/handReadingDrill.js';
import { renderBoardReadingDrill } from './screens/boardReadingDrill.js';
import { renderAnomalyScreen } from './screens/anomaly.js';
import { renderRobustnessScreen } from './screens/robustness.js';
import { renderReview, renderReviewList, type ReviewHandle } from './screens/review.js';
import { readOnlyHeadline, renderSettings, type SettingsStatus } from './screens/settings.js';
import { renderSpacing } from './screens/spacing.js';
import { renderTrainScreen, type TrainMode as TrainModeSpec } from './screens/train.js';
import { conceptStatesFromLog, dueNow, gate, posterior, type ConceptState } from '../core/schedule.js';
import { remediationQueue } from '../core/contrastManifest.js';
import { renderTable, BB, START_STACK, type TableHandle } from './screens/table.js';
import { renderAssessmentScreen } from './screens/assessment.js';
import type { AssessmentGrade } from '../core/assessmentBlock.js';
import { renderVarianceScreen } from './screens/variance.js';
import type { SessionPlan } from '../core/sessionPlan.js';
import { beginFocusRestore } from './focusRestore.js';
import { SECTIONS, SECTION_GROUP_STARTS, sectionOf, subNavOf, type Leaf, type Section } from './nav.js';
import { renderSubNav } from './components/subnav.js';
import { renderPlay } from './screens/play.js';
import type { TableSize } from '../core/tableSize.js';
import { renderProfileTransfer, type TransferBridge } from './components/profileTransfer.js';

const DEFAULT_SEED = 42;

interface OffsuitBridge extends TransferBridge {
  loadState: () => Promise<Record<string, unknown>>;
  /** Main answers `{ saved: false, readOnly }` when it refused the write; the in-memory bridge answers nothing. */
  saveState: (obj: Record<string, unknown>) => Promise<{ saved: boolean; readOnly: string | null; failed?: string } | void>;
  getSeed: () => Promise<number | null>;
  readSettings?: () => Promise<SettingsStatus>;
  setTheme?: (theme: string) => Promise<string>;
  deleteProfile?: (confirmation: string) => Promise<{ deleted: boolean }>;
}

declare global {
  interface Window {
    offsuit?: OffsuitBridge;
  }
}

/** Outside Electron (`npm run dev`) there is no preload bridge; keep the app debuggable in a plain browser. */
function bridge(): OffsuitBridge {
  if (window.offsuit) return window.offsuit;
  let mem: Record<string, unknown> = {};
  return {
    loadState: async () => mem,
    saveState: async (obj) => {
      mem = obj;
    },
    getSeed: async () => null,
  };
}

/**
 * Set the document theme. Graphite is the :root default, so it needs no attribute — clearing the
 * attribute for graphite keeps first paint (and the default case) attribute-free and FOUC-free; any
 * other theme is a single documentElement attribute the bundled CSS keys off. Called once in boot()
 * before the first render, and again on a live change from Settings.
 */
function applyTheme(theme: string): void {
  const root = document.documentElement;
  if (theme && theme !== 'graphite') root.setAttribute('data-theme', theme);
  else root.removeAttribute('data-theme');
}

/** In a plain browser there is no main process: an in-memory profile and the default theme. */
const LOCAL_ONLY_SETTINGS: SettingsStatus = {
  profile: { path: '(in-memory)', backupCount: 0, lastRecovery: 'fresh' },
  deleteConfirmPhrase: 'DELETE PROFILE',
  theme: 'graphite',
};

/** A destination (nav.ts): the bar's sections, the Study and Progress sub-navs, and Settings. */
type Tab = Leaf;

/**
 * The practice and maintenance surfaces the Train hub folds together, in rail order. `band` splits the
 * evergreen practice surfaces (usable on day one) from the maintenance ones (history-driven, empty on a
 * fresh profile).
 */
type TrainMode = 'puzzle' | 'drill' | 'reading' | 'board' | 'anomaly' | 'robustness' | 'charts' | 'repair' | 'spacing';
const TRAIN_MODES: readonly {
  mode: TrainMode;
  label: string;
  testid: string;
  band: 'practice' | 'maintenance';
}[] = [
  { mode: 'puzzle', label: 'Spots', testid: 'tab-puzzle', band: 'practice' },
  { mode: 'drill', label: 'Math', testid: 'tab-drill', band: 'practice' },
  { mode: 'reading', label: 'Reading', testid: 'tab-reading', band: 'practice' },
  { mode: 'board', label: 'Sight', testid: 'tab-board', band: 'practice' },
  { mode: 'anomaly', label: 'Speed', testid: 'tab-anomaly', band: 'practice' },
  { mode: 'robustness', label: 'Stress', testid: 'tab-robustness', band: 'practice' },
  { mode: 'charts', label: 'Charts', testid: 'tab-charts', band: 'practice' },
  { mode: 'repair', label: 'Leaks', testid: 'tab-repair', band: 'maintenance' },
  { mode: 'spacing', label: 'Upkeep', testid: 'tab-spacing', band: 'maintenance' },
];

/** The spade mark (the mock's SVG, not the Unicode glyph) and the wordmark; the mark alone below 1040px. */
function renderBrand(): HTMLElement {
  const brand = document.createElement('div');
  brand.className = 'brand';
  const word = document.createElement('span');
  word.className = 'brand-word';
  word.textContent = 'Offsuit';
  brand.append(spadeIcon(), word);
  return brand;
}

async function boot(): Promise<void> {
  const base = bridge();
  /**
   * True while saves are failing (a full disk). Shown in the same banner as read-only, cleared by the
   * next save that lands, so nobody plays on believing a session is being kept when it is not.
   */
  let saveFailing = false;
  // One shared cue player; it constructs its AudioContext lazily on the first mistake with sound on.
  const soundPlayer = createSoundPlayer();
  // Every save goes through here, so a refusal or a failure shows the banner the moment it happens.
  const io: OffsuitBridge = {
    ...base,
    saveState: async (obj) => {
      // While a delete is in flight nothing is written: a save of the old session landing after it would undo it.
      if (deleting) return { saved: false, readOnly: null, failed: 'deleting' };
      // Nor while an import replaces the profile: this session is the one being replaced, and the app reloads.
      if (replacing) return { saved: false, readOnly: null, failed: 'replacing' };
      let outcome: Awaited<ReturnType<OffsuitBridge['saveState']>>;
      try {
        outcome = await base.saveState(obj);
      } catch {
        outcome = { saved: false, readOnly: null, failed: 'ipc' };
      }
      const failing = outcome ? !outcome.saved && outcome.readOnly == null : false;
      if (failing !== saveFailing) {
        saveFailing = failing;
        paintReadOnly();
      }
      if (outcome && !outcome.saved && outcome.readOnly != null && settings.profile.readOnly == null) {
        await refreshSettings();
      }
      return outcome;
    },
  };
  const seed = (await io.getSeed()) ?? DEFAULT_SEED;
  let session: SessionState = deserialize(await io.loadState());
  /** A profile delete is awaiting main. */
  let deleting = false;
  /** An import is replacing the profile: nothing more is saved, and the app reloads onto the import. */
  let replacing = false;

  let tab: Tab = 'home';
  // Which mode the Train hub opens on. Set by the recommender's "drill" route or a rail click; defaults
  // to Spots, the one surface usable with zero prior state.
  let trainMode: TrainMode = 'puzzle';
  let table: TableHandle | null = null;
  /**
   * The assessment block is a panel within the Play tab. When true the Play tab shows the block instead
   * of the launcher or a table; finishing or leaving it returns to Home.
   */
  let assessmentActive = false;
  /**
   * The variance explainer is a panel within the Play tab, opened from the Progress results-graph
   * refusal's route; leaving it returns to Progress.
   */
  let varianceActive = false;
  let settings: SettingsStatus = (await io.readSettings?.()) ?? LOCAL_ONLY_SETTINGS;
  // Apply the chosen theme before the first render. Graphite is the :root default (already painted with
  // no JS); only a non-default choice needs the attribute.
  applyTheme(settings.theme);
  /**
   * Where the Profile tab is: the profile itself, the hand picker, or one hand's replay. The picker
   * is its own view rather than a section of the profile because the profile column has no spare
   * height at 900x640 — see screens/profile.ts.
   */
  let profileView:
    | { at: 'profile' }
    | { at: 'picker' }
    | { at: 'replay'; index: number }
    | { at: 'career' } = {
    at: 'profile',
  };
  let review: ReviewHandle | null = null;

  const app = document.getElementById('app');
  if (!app) throw new Error('#app missing');

  const nav = document.createElement('nav');
  nav.className = 'tabs';
  const screen = document.createElement('main');
  screen.className = 'screen';
  /**
   * The read-only banner: shown over every screen while main refuses to save, so nobody plays a long
   * session believing it is being kept. Fixed-position and click-through, so it never moves layout or
   * blocks a control; Settings carries the full explanation.
   */
  const readOnlyBanner = document.createElement('div');
  readOnlyBanner.className = 'profile-read-only';
  readOnlyBanner.dataset.testid = 'read-only-banner';
  readOnlyBanner.setAttribute('role', 'status');
  readOnlyBanner.hidden = true;
  app.replaceChildren(nav, screen, readOnlyBanner);
  screen.addEventListener('animationend', (e) => {
    if (e.animationName === 'screen-in') screen.classList.remove('enter');
  });
  function paintReadOnly(): void {
    const reason = settings.profile.readOnly ?? (saveFailing ? 'save-failing' : null);
    readOnlyBanner.hidden = reason === null;
    readOnlyBanner.dataset.reason = reason ?? '';
    readOnlyBanner.textContent = reason === null ? '' : readOnlyHeadline(reason);
  }
  paintReadOnly();

  /** Go to a destination. A section click lands on that section's front. */
  function go(leaf: Leaf): void {
    // A section change rises in once (styles-polish.css); a re-render of the same screen does not.
    if (leaf !== tab) {
      screen.classList.remove('enter');
      void screen.offsetWidth;
      screen.classList.add('enter');
    }
    tab = leaf;
    // Leaving Hands drops a replay: coming back to a half-stepped hand is state nobody asked to keep.
    profileView = { at: 'profile' };
    render();
    // The backup count moves while the learner is elsewhere, so opening Settings re-reads.
    if (leaf === 'settings') void refreshSettings();
  }

  // The bar is built once and only its selected flag changes per render, so the shared thumb can slide
  // from the old section to the new one (and a clicked tab keeps keyboard focus).
  const tabButtons = new Map<Section, HTMLButtonElement>();
  const strip = document.createElement('div');
  strip.className = 'tab-strip';
  for (const t of SECTIONS) {
    if (SECTION_GROUP_STARTS.has(t.id)) {
      const divider = document.createElement('span');
      divider.className = 'tab-divider';
      divider.setAttribute('aria-hidden', 'true');
      strip.appendChild(divider);
    }
    const b = document.createElement('button');
    b.className = 'tab';
    b.dataset.testid = t.testid;
    b.textContent = t.label;
    b.addEventListener('click', () => go(t.leaf));
    tabButtons.set(t.id, b);
    strip.appendChild(b);
  }
  // Settings is a title-bar button, not a section; it keeps the old tab's testid.
  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.className = 'nav-settings';
  settingsButton.dataset.testid = 'tab-settings';
  settingsButton.setAttribute('aria-label', 'Settings');
  settingsButton.title = 'Settings';
  settingsButton.appendChild(gearIcon());
  settingsButton.addEventListener('click', () => go('settings'));

  function paintTabs(): void {
    const lit = sectionOf(tab);
    for (const [id, button] of tabButtons) {
      button.dataset.active = String(lit === id);
      if (lit === id) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    settingsButton.dataset.active = String(tab === 'settings');
    if (tab === 'settings') settingsButton.setAttribute('aria-current', 'page');
    else settingsButton.removeAttribute('aria-current');
  }

  const navSpacer = document.createElement('div');
  navSpacer.className = 'nav-spacer';
  navSpacer.setAttribute('aria-hidden', 'true');
  nav.setAttribute('aria-label', 'Sections');
  nav.append(renderBrand(), strip, settingsButton, navSpacer);
  attachThumb(strip, 'button.tab');

  function teardownTable(): void {
    table?.destroy();
    table = null;
  }

  function teardownReview(): void {
    review?.destroy();
    review = null;
  }

  async function onHandComplete(record: HandRecord): Promise<void> {
    session = recordHand(session, record);
    await io.saveState(serialize(session));
    // The table screen stays mounted showing the result; only the persisted totals changed.
  }

  async function onRebuy(): Promise<void> {
    session = rebuy(session);
    await io.saveState(serialize(session));
  }

  /** O5: persist the -EV villain calls a completed hand revealed. The table already scored them. */
  async function onGifts(gifts: readonly GiftEntry[]): Promise<void> {
    session = recordGifts(session, gifts);
    await io.saveState(serialize(session));
  }

  async function onPrediction(outcome: PredictOutcome, confidence: Confidence): Promise<void> {
    session = recordPrediction(session, outcome, confidence);
    await io.saveState(serialize(session));
  }

  /** Persist one preflop chart-drill answer so its class mastery survives a restart. */
  async function onChartAnswer(handClass: string, correct: boolean): Promise<void> {
    session = recordChartAnswer(session, handClass, correct);
    await io.saveState(serialize(session));
  }

  /** Persist one saved preflop range (upsert by name) so the learner's library survives a restart. */
  async function onSaveRange(range: SavedRange): Promise<void> {
    session = saveRange(session, range);
    await io.saveState(serialize(session));
  }

  /** Persist the deletion of a saved range so the library stays in sync across a restart. */
  async function onDeleteRange(name: string): Promise<void> {
    session = deleteRange(session, name);
    await io.saveState(serialize(session));
  }

  /** Persist one completed puzzle scenario so its best score survives a restart. */
  async function onPuzzleComplete(scenarioId: string, correct: number): Promise<void> {
    session = recordPuzzleResult(session, scenarioId, correct);
    await io.saveState(serialize(session));
  }

  /**
   * Persist every graded decision from a finished assessment block. Each becomes an AssessmentDecision
   * tagged (in the progress input) mode:'assessment', so it feeds the assessment-EV-loss metric alone.
   * `correct` mirrors the practice path: a decision that cost nothing (severity 'free') is correct. One
   * timestamp for the whole block — the block was played in one sitting, so the week window is the same.
   */
  async function onAssessmentComplete(grades: readonly AssessmentGrade[]): Promise<void> {
    const at = Date.now();
    for (const g of grades) {
      session = recordAssessment(session, {
        at,
        evLossBb: g.grade.evLossBb,
        correct: g.grade.severity === 'free',
        // Carried so the standing score can filter to sound-math charges on contested spots.
        principle: g.grade.principle,
        toCall: g.toCall,
        street: g.street,
      });
    }
    await io.saveState(serialize(session));
  }

  /** Persist one recorded lexicon attempt so an accepted mechanism sentence keeps naming its concept (L1). */
  async function onLexiconAttempt(attempt: LexiconAttempt): Promise<void> {
    session = recordLexiconAttempt(session, attempt);
    await io.saveState(serialize(session));
  }

  /** Persist drill fading events so a concept's scaffolding rung survives a restart (T6/T7). */
  async function onFadingEvents(events: readonly FadingEvent[]): Promise<void> {
    session = recordFadingEvents(session, events);
    await io.saveState(serialize(session));
  }

  /** Persist one graded RFI spot so the interleaving view's class list survives a restart (Q1/Q2). */
  async function onInterleaveSpot(spotClass: string, module: string, correct: boolean): Promise<void> {
    session = recordInterleaveSpot(session, spotClass, module, correct);
    await io.saveState(serialize(session));
  }

  /** Persist one graded anomaly-drill response so the lifetime tally survives a restart (O8). */
  async function onAnomalyResponse(scored: {
    correct: boolean;
    fast: boolean;
    tag: 'missed-anomaly' | 'false-alarm' | 'slow' | null;
  }): Promise<void> {
    session = recordAnomalyResponse(session, scored);
    await io.saveState(serialize(session));
  }

  /**
   * The per-concept learner states the scheduler and recommender both reason over, derived from the
   * Drill's persisted graded history. Only 'graded' events are opportunities (hint / support-faded
   * events are not), so the states are built from real reps with nothing invented. Shared by the
   * Spacing queue and the launcher recommendation so both see the same history.
   */
  function deriveConcepts(): ConceptState[] {
    return conceptStatesFromLog(session.fadingLog.filter((event) => event.kind === 'graded'));
  }

  /**
   * Per-KC mastery bars for the Progress screen (P2, "the primary progress surface"). The composition
   * root is the right home for this: progress.ts and schedule.ts deliberately do not import each other
   * (progress.ts:330 — one owns the beta-binomial learner model, the other the display), so main.ts is
   * where their plain shapes meet. Each concept's own graded-rep history becomes a posterior + gate
   * status; nothing is invented. `errorSignature` is null because the graded fadingLog carries no error
   * tag — fabricating one would be the exact dishonesty the progress module exists to avoid, and
   * kcCaption already renders null as 'unattributed'. The concept id is used as the label, matching how
   * the Spacing screen already surfaces concepts.
   */
  function deriveKcs(now: number): KcEvidence[] {
    return deriveConcepts().map((state): KcEvidence => {
      const p = posterior(state, now);
      return {
        id: state.id,
        label: state.id,
        status: gate(state, now).status,
        posteriorMean: p.mean,
        ciLower: p.ciLower,
        ciUpper: p.ciUpper,
        opportunities: p.opportunities,
        errorSignature: null,
      };
    });
  }

  /** Steps per puzzle scenario, so puzzleCoverage can count clean full solves. Read from SCENARIOS. */
  const puzzleStepCounts = Object.fromEntries(SCENARIOS.map((s) => [s.id, s.target.length]));

  /**
   * The learner's STANDING ("Depth"): the table depth earned from decision quality + mastery, never
   * chips. Computed from the same honest
   * inputs the Progress screen uses — the mastered-KC count from the gated concept states, and puzzle
   * coverage — plus the assessment decisions (already structurally StandingDecision). The ratcheted floor
   * is persisted back onto the session so it only ever climbs.
   */
  function currentStanding(now: number): { depth: Depth; label: string; form: FormState } {
    const masteredKcCount = deriveConcepts().filter((state) => gate(state, now).status === 'mastered').length;
    const coverage = puzzleCoverage(session.puzzleProgress, puzzleStepCounts);
    const result = standing(
      {
        decisions: session.assessments,
        masteredKcCount,
        puzzleCoverage: coverage,
        depthFloor: session.depthFloor,
      },
      now,
    );
    // Ratchet: persist the deepest earned depth so it never drops. Only write when it actually grows,
    // so a plain re-render does not churn the save file.
    if (result.current > session.depthFloor) {
      session = { ...session, depthFloor: result.current };
      void io.saveState(serialize(session));
    }
    // Current form is the SEPARATE live reading (clause c) — it never touches the ratcheted depth; a bad
    // run shows up here, not as a demotion. Same honest evLossBb over the same eligibility filter.
    const form = currentForm(session.assessments, now).state;
    return { depth: result.depth, label: depthLabel(result.depth), form };
  }

  /**
   * Assemble the Career record's inputs from the SAME already-derived, honest sources the standing and
   * Progress screen use — nothing here is fabricated or computed anew. Activity timestamps are the hand
   * playedAt (absent on legacy hands, filtered out) plus each assessment's `at`, used only to count
   * distinct days practised (career.ts never builds a shame counter from them).
   */
  function buildCareerInput(now: number): CareerInput {
    const masteredKcCount = deriveConcepts().filter((state) => gate(state, now).status === 'mastered').length;
    const handTimestamps = session.hands
      .map((hand) => hand.playedAt)
      .filter((ts): ts is number => typeof ts === 'number');
    const assessmentTimestamps = session.assessments.map((decision) => decision.at);
    return {
      decisions: session.assessments,
      masteredKcCount,
      puzzleCoverage: puzzleCoverage(session.puzzleProgress, puzzleStepCounts),
      depthFloor: session.depthFloor,
      // The RAW stats (vpipHands/pfrHands/leakCostBb) career.ts needs, not the display SessionSummary
      // computeStats derives — biggestLeakOf reads stats.leakCostBb directly.
      stats: session.stats,
      calibration: session.calibration,
      rebuys: session.rebuys,
      assessmentsTaken: session.assessments.length,
      activityTimestamps: [...handTimestamps, ...assessmentTimestamps],
      // The learner's own day (4 am local), not UTC: an evening session belongs to that evening.
      dayKeyOf: systemDayKeyOf(),
    };
  }

  /**
   * N2's single suggestion for the launcher.
   *
   * The recommender now sees REAL concept states derived from the Drill log, so its spacing-debt,
   * fluency-gate and mastery sources can actually fire — they read the beta-binomial posterior and the
   * due schedule, both computable from graded reps alone. Reaction-time fluency is NOT among them and
   * stays unrecorded, so nothing here fabricates timing data. On a fresh profile the log is empty, the
   * concept list is empty, and `recommend` falls back to leak-cost candidates or returns null, which
   * the card renders as "nothing is owed yet" rather than a fabricated first task.
   *
   * `now` is passed rather than read inside core, so the recommendation stays a pure function of state.
   */
  function currentRecommendation(): { suggestion: Suggestion | null; askPreference: boolean } {
    const suggestion = recommend({
      concepts: deriveConcepts(),
      leaks: computeStats(session).leaks,
      // BACKLOG #2 / G2: reach-weight the error-tag family so study priority is `mean(ΔEV) × reach`,
      // not raw session cost — a leak in a spot you reach often outranks an equally costly rare one.
      // Built from the SAME graded hero decisions the leak tally aggregates; empty on a fresh profile,
      // where recommend falls back to the raw-cost leaks unchanged.
      rw: deriveRwReport(),
      recommender: session.recommender,
      now: Date.now(),
    });
    return { suggestion, askPreference: shouldAskPreference(session.recommender) };
  }

  /**
   * The reach-weighted study-priority report (rw.ts) the recommender ranks the error-tag family by.
   * Only graded decisions with a coach principle are leaks (free spots carry a null principle and are
   * skipped, mirroring the raw-cost leak tally); `classDecisionsFor` drops any class the frozen
   * reference table does not cover, so an unexpected principle or street never throws on Home.
   */
  function deriveRwReport(): ReturnType<typeof reachWeightedLoss> {
    const graded: GradedDecision[] = [];
    for (const hand of session.hands) {
      for (const decision of hand.decisions ?? []) {
        const verdict = decision.verdict;
        if (verdict && verdict.principle) {
          graded.push({ street: decision.street, principle: verdict.principle, deltaEvBb: verdict.evLossBb });
        }
      }
    }
    return reachWeightedLoss(classDecisionsFor(graded), REFERENCE_REACH);
  }

  /**
   * Accepting routes the learner at the suggestion's subject. Deliberately conservative: an unknown
   * subject opens the Drill tab rather than doing nothing, because a suggestion whose button is inert
   * is worse than one that lands somewhere sensible.
   */
  async function onAcceptSuggestion(suggestion: Suggestion): Promise<void> {
    session = { ...session, recommender: acceptSuggestion(session.recommender) };
    // The non-error-tag route lands on the Math (drill) rung of the Train hub — the arithmetic trainer
    // that used to be its own tab. error-tag routes to Learn as before.
    if (suggestion.source === 'error-tag') {
      tab = 'learn';
    } else {
      tab = 'train';
      trainMode = 'drill';
    }
    render();
    await io.saveState(serialize(session));
  }

  /** N4: the override is logged through core, with no alternative invented when none was named. */
  async function onDeclineSuggestion(suggestion: Suggestion): Promise<void> {
    session = {
      ...session,
      recommender: declineSuggestion(session.recommender, suggestion, '', Date.now()),
    };
    render();
    await io.saveState(serialize(session));
  }

  async function onPreferSource(source: Source): Promise<void> {
    session = { ...session, recommender: preferSource(session.recommender, source) };
    render();
    await io.saveState(serialize(session));
  }

  async function onCoachedModeChange(on: boolean): Promise<void> {
    session = setCoachedMode(session, on);
    await io.saveState(serialize(session));
  }

  /** Re-read from main after every mutation, so the screen reports the resolved state, not a guess. */
  async function refreshSettings(): Promise<void> {
    settings = (await io.readSettings?.()) ?? LOCAL_ONLY_SETTINGS;
    paintReadOnly();
    if (tab === 'settings') render();
  }

  async function onDeleteProfile(confirmation: string): Promise<void> {
    deleting = true;
    let outcome: { deleted: boolean } | undefined;
    try {
      outcome = await io.deleteProfile?.(confirmation);
    } finally {
      deleting = false;
    }
    // Only on a real delete: main refuses an unconfirmed call, and dropping the session anyway would
    // destroy in memory exactly what the gate just refused to destroy on disk. On a real delete the
    // session MUST go, or the next save would write the deleted log straight back.
    if (outcome?.deleted === true) {
      session = deserialize({});
      teardownTable();
    }
    await refreshSettings();
  }

  async function onSoundCuesChange(on: boolean): Promise<void> {
    session = setSoundCues(session, on);
    render();
    await io.saveState(serialize(session));
  }

  async function onThemeChange(theme: string): Promise<void> {
    // Apply optimistically for an instant switch, then reconcile to what main actually stored: it
    // clamps to a known theme, so if the request was unknown the DOM follows the stored value, never
    // the rejected one. This keeps the attribute, the persisted file, and the selector all in sync.
    applyTheme(theme);
    const stored = (await io.setTheme?.(theme)) ?? theme;
    if (stored !== theme) applyTheme(stored);
    settings = { ...settings, theme: stored };
    render();
  }

  function startTable(plan?: SessionPlan, tableSize: TableSize = 4): void {
    teardownTable();
    // A table lives under Play, wherever it was started from. A panel left open must not cover it.
    assessmentActive = false;
    varianceActive = false;
    tab = 'play';
    paintTabs();
    // The session planner (when the learner started from it) models a whole-task live-hand count; a
    // planned session is bounded by it so it honours the plan rather than running forever. The plain
    // New session path passes no plan → undefined → the classic unbounded table.
    const handLimit = plan?.blocks.find((b) => b.kind === 'whole-task')?.units;
    // The table's depth tracks the learner's earned STANDING: a 200bb table is a genuinely different
    // game than a 40bb one (the climb payoff). Calibrating (depth 0) → null → the classic 100bb table.
    // The villains' commitTax (ai.ts) makes them play a deep stack honestly, so this is a real reward,
    // not just a bigger number.
    //
    // AFFORDABILITY BOUND: bankroll is "pocket + chips on the table", modelled around the 5000 sit-down,
    // so a learner may not buy in DEEPER than they can back. Cap the deep stack at the bankroll, floored
    // at the standard 5000 table — so a flush learner sits at full earned depth, an in-between one sits
    // at what they own, and a broke learner still gets the classic table (exactly today's behaviour).
    // Depth 0 stays undefined → renderTable's default, so nothing changes for a Calibrating profile.
    const depthStack = depthToStack(currentStanding(Date.now()).depth, BB);
    const buyIn = affordableStack(depthStack, session.bankroll, START_STACK);
    table = renderTable({
      seed,
      bankroll: session.bankroll,
      handNumber: session.stats.handsPlayed + 1,
      startStack: buyIn ?? undefined,
      handLimit,
      tableSize,
      coachedMode: session.coachedMode,
      onHandComplete: (r) => void onHandComplete(r),
      onRebuy: () => void onRebuy(),
      onGifts: (gifts) => void onGifts(gifts),
      onPrediction: (outcome, confidence) => void onPrediction(outcome, confidence),
      onCoachedModeChange: (on) => void onCoachedModeChange(on),
      // A verdict that costs chips chimes, if the learner asked for sound. Gated here so with it off no
      // AudioContext is ever built.
      onMistake: () => {
        if (session.soundCues) soundPlayer.play();
      },
      // Hero busted out (or the planned hands played): back to Home, where the bankroll and a fresh table are.
      onSessionOver: () => {
        teardownTable();
        go('home');
      },
    });
    screen.replaceChildren(table.root);
  }

  function render(): void {
    // Screens without their own repaint hook (settings toggles, the theme picker, …) rebuild by a
    // full screen swap here, which drops keyboard focus to <body>. Capture the focused control inside
    // `screen` and restore it after the swap. Scoped to `screen`, not `app`, so a real tab switch
    // (focus on a nav button) is left alone — the browser keeps focus on the clicked tab.
    const restoreScreenFocus = beginFocusRestore(screen);
    try {
      renderInner();
    } finally {
      restoreScreenFocus();
    }
  }

  function renderInner(): void {
    paintTabs();

    // Every non-play tab tears the table down: a hand left mounted behind another screen would keep
    // its AI timer running and deal on while nobody is watching it.
    if (tab !== 'play' && tab !== 'home') {
      teardownTable();
      teardownReview();
      // A settings toggle rebuilds its column: keep the column where it was, so a switch low on the page stays in view.
      const before = screen.querySelector<HTMLElement>('.settings-screen');
      const kept = before ? { id: before.dataset.testid, top: before.scrollTop } : null;
      screen.replaceChildren(renderTab(tab));
      const after = screen.querySelector<HTMLElement>('.settings-screen');
      if (kept !== null && after !== null && after.dataset.testid === kept.id) after.scrollTop = kept.top;
      return;
    }

    teardownReview();
    if (tab === 'home') {
      // Home is the launcher; the tables live under Play, so leaving Play for Home leaves its table.
      teardownTable();
      renderHomeTab();
      return;
    }

    // Play tab: the assessment block wins if it is open, then variance, then a live table, else the launcher.
    if (assessmentActive) {
      screen.replaceChildren(
        renderAssessmentScreen({
          // The session seed offset by the hand count so successive blocks are not identical, while any
          // one block stays reproducible for its run.
          seed: seed + session.stats.handsPlayed,
          onComplete: (grades) => void onAssessmentComplete(grades),
          onExit: () => {
            assessmentActive = false;
            go('home');
          },
        }),
      );
      return;
    }
    if (varianceActive) {
      screen.replaceChildren(
        renderVarianceScreen({
          onExit: () => {
            varianceActive = false;
            go('progress');
          },
        }),
      );
      return;
    }
    if (table) {
      screen.replaceChildren(table.root);
      return;
    }
    screen.replaceChildren(
      renderPlay({
        session,
        onNewSession: () => startTable(),
        onNewSixMax: () => startTable(undefined, 6),
        onStartPlanned: (plan) => startTable(plan),
        onStartAssessment: () => {
          assessmentActive = true;
          render();
        },
      }),
    );
  }

  /** Home: the launcher, with what the hand log says so far beside it. */
  function renderHomeTab(): void {
    screen.replaceChildren(
      renderHome({
        session,
        standing: currentStanding(Date.now()),
        onNewSession: () => startTable(),
        onOpenTrain: () => go('train'),
        onOpenLearn: () => go('learn'),
        onOpenHand: (handNumber) => {
          const index = session.hands.findIndex((h) => h.handNumber === handNumber);
          tab = 'hands';
          profileView = index >= 0 ? { at: 'replay', index } : { at: 'picker' };
          render();
        },
        side: [
          renderHomeSide(computeStats(session), () => {
            trainMode = 'repair';
            go('train');
          }),
        ],
        recommendation: currentRecommendation(),
        recommendationHandlers: {
          onAccept: (suggestion) => void onAcceptSuggestion(suggestion),
          onDecline: (suggestion) => void onDeclineSuggestion(suggestion),
          onPrefer: (source) => void onPreferSource(source),
        },
      }),
    );
  }

  /** Renders one Train-hub surface. Called fresh on every rail switch, so no timer outlives a visit. */
  function renderTrainMode(mode: TrainMode): HTMLElement {
    if (mode === 'puzzle') {
      return renderPuzzleScreen({
        progress: session.puzzleProgress,
        onComplete: (scenarioId, correct) => void onPuzzleComplete(scenarioId, correct),
      });
    }
    if (mode === 'repair') {
      return renderContrastScreen({
        hands: session.hands,
        lexicon: session.lexicon,
        onLexiconAttempt: (attempt) => void onLexiconAttempt(attempt),
      });
    }
    if (mode === 'drill') {
      return renderDrillScreen({
        fadingLog: session.fadingLog,
        onFadingEvents: (events) => void onFadingEvents(events),
      });
    }
    if (mode === 'anomaly') {
      const t = session.anomalyTally;
      return renderAnomalyScreen({
        lifetime: {
          attempts: t.attempts,
          correct: t.correct,
          fast: t.fast,
          missedAnomaly: t.missedAnomaly,
          falseAlarm: t.falseAlarm,
          slow: t.slow,
        },
        onResponse: (scored) => void onAnomalyResponse(scored),
      });
    }
    if (mode === 'charts') {
      return renderCharts({
        mastery: session.chartMastery,
        onAnswer: (handClass, correct) => void onChartAnswer(handClass, correct),
        onSpot: (spotClass, module, correct) => void onInterleaveSpot(spotClass, module, correct),
      });
    }
    if (mode === 'reading') return renderHandReadingDrill();
    if (mode === 'board') return renderBoardReadingDrill();
    if (mode === 'robustness') return renderRobustnessScreen();
    // 'spacing' (Upkeep): real graded history grouped into per-concept states (see deriveConcepts). On a
    // fresh profile the log is empty and the screen says so.
    return renderSpacing({ concepts: deriveConcepts(), now: Date.now() });
  }

  /**
   * The muted, zero-suppressed count a maintenance rung shows after its label. Both are REAL pending
   * work the app already computes for the screens themselves — Leaks reads the remediation queue the
   * repair screen builds, Upkeep the due-rep count the spacing screen shows — so the rail never
   * fabricates a number. Zero returns null (the hub then shows nothing), so a fresh profile's empty
   * rungs stay bare rather than announcing "0 to fix".
   */
  function trainNote(mode: TrainMode): string | null {
    if (mode === 'repair') {
      // remediationQueue returns the WHOLE manifest (fired entries first, then the rest as null), so its
      // length is constant — the honest count is only the entries a real leak actually FIRED.
      const n = remediationQueue(session.hands).filter((q) => q.firedBy !== null).length;
      return n > 0 ? `${n} to fix` : null;
    }
    if (mode === 'spacing') {
      const n = dueNow(deriveConcepts(), Date.now()).length;
      return n > 0 ? `${n} due` : null;
    }
    return null;
  }

  /** Builds the hub's mode list, binding each rung to its fresh-render thunk, old testid and any count. */
  function renderTrainTab(): HTMLElement {
    const modes: TrainModeSpec[] = TRAIN_MODES.map((m) => ({
      id: m.mode,
      label: m.label,
      testid: m.testid,
      band: m.band,
      note: trainNote(m.mode),
      render: () => renderTrainMode(m.mode),
    }));
    return renderTrainScreen({ modes, initialMode: trainMode });
  }

  /** A destination's screen, inside its section's sub-nav when it has one (Study, Progress). */
  function renderTab(which: Exclude<Tab, 'play' | 'home'>): HTMLElement {
    const body = renderLeaf(which);
    const items = subNavOf(which);
    if (items === null) return body;
    const study = sectionOf(which) === 'study';
    return renderSubNav({
      title: study ? 'Study' : 'Progress',
      note: study ? 'Reference tools. Nothing here is graded.' : 'Everything here stays on this machine.',
      items,
      lit: which,
      onPick: (leaf) => go(leaf),
      body,
      testid: study ? 'study-nav' : 'progress-nav',
    });
  }

  function renderLeaf(which: Exclude<Tab, 'play' | 'home'>): HTMLElement {
    if (which === 'hands') return renderProfileTab();
    if (which === 'learn') return renderLessonScreen();
    if (which === 'train') return renderTrainTab();
    if (which === 'chart-bank') return renderChartBank();
    if (which === 'equity') return renderEquityCalculator();
    if (which === 'ranges') {
      return renderRangeEditor({
        ranges: session.savedRanges,
        onSave: (range) => void onSaveRange(range),
        onDelete: (name) => void onDeleteRange(name),
      });
    }
    if (which === 'progress') {
      /*
       * REAL DECISIONS, HONESTLY WITHHELD ELSEWHERE. The hand log now carries per-decision verdicts
       * (evLossBb + severity) and a playedAt timestamp, so the effort metric — graded decisions this
       * week — is computed from real play via decisionRecordsFromHands. What stays empty is deliberate:
       *  - `hands: []` keeps the win rate WITHHELD. It needs the all-in-adjusted evBb, which HandRecord
       *    does not store (only actual chips), and fabricating evBb from net would be inventing the one
       *    number P1 most forbids faking.
       *  - `fluency: []` because no reaction time is recorded anywhere, so no category can honestly pass.
       * Core's refusals then do the right thing: the win rate reads "need more hands", the results graph
       * is refused with its route out, and the assessment EV-loss reads from real blocks when the learner
       * has played one (empty until then — never a fabricated zero).
       */
      const progressNow = Date.now();
      return renderProgressScreen({
        input: {
          // Practice decisions come from real play; assessment spots are the separately-tagged block
          // decisions, mapped to mode:'assessment' so they feed the assessment-EV-loss metric ALONE
          // (progress.ts filters on mode). tag/sure mirror the practice path: the block records neither.
          decisions: [
            ...decisionRecordsFromHands(session.hands),
            ...session.assessments.map((a) => ({
              at: a.at,
              mode: 'assessment' as const,
              evLossBb: a.evLossBb,
              tag: null,
              sure: false,
              correct: a.correct,
            })),
          ],
          hands: [],
          fluency: [],
          botConfigId: 'default',
        },
        // The bars ARE the primary surface (P2): each concept's real graded-rep history rendered as a
        // posterior + gate status. Empty on a fresh profile (no reps yet), which the screen shows as
        // "nothing is locked" rather than a blank — so this never fabricates a first bar.
        kcs: deriveKcs(progressNow),
        now: progressNow,
        onOpenVariance: () => {
          varianceActive = true;
          tab = 'play';
          render();
        },
        onStartAssessment: () => {
          assessmentActive = true;
          tab = 'play';
          render();
        },
      });
    }
    return renderSettings({
      status: settings,
      soundCues: session.soundCues,
      handlers: {
        onDeleteProfile: (confirmation) => void onDeleteProfile(confirmation),
        onSoundCuesChange: (on) => void onSoundCuesChange(on),
        onThemeChange: (theme) => void onThemeChange(theme),
      },
      profileTransfer: renderProfileTransfer({
        bridge: io,
        current: { hands: session.hands.length, bankroll: session.bankroll },
        onReplacing: () => {
          replacing = true;
        },
        onReplaced: (replaced) => {
          // Every screen holds the old profile; a reload starts them all from the import.
          if (replaced) window.location.reload();
          else replacing = false;
        },
      }),
    });
  }

  /**
   * The Hands leaf, either the session record itself or the replay of one logged hand. A hand asked for
   * and no longer in the capped log falls back to the picker rather than an error screen.
   */
  function renderProfileTab(): HTMLElement {
    const goto = (next: typeof profileView): void => {
      profileView = next;
      render();
    };

    if (profileView.at === 'replay') {
      // Identified by its position in the log, not by handNumber: handNumber is not unique. A save
      // written before it was recorded parses every hand to 0, so a lookup by number would open the
      // first such hand whichever row the learner clicked — someone else's cards under their click.
      // A row that has aged out of the capped log falls back to the picker, not to an error screen.
      const hand = session.hands[profileView.index];
      if (hand !== undefined) {
        review = renderReview({ hand, onBack: () => goto({ at: 'picker' }) });
        return review.root;
      }
      profileView = { at: 'picker' };
    }

    if (profileView.at === 'picker') {
      return renderReviewList({
        hands: session.hands,
        onOpen: (index) => goto({ at: 'replay', index }),
        onBack: () => goto({ at: 'profile' }),
      });
    }

    if (profileView.at === 'career') {
      return renderCareer({
        record: careerRecord(buildCareerInput(Date.now()), Date.now()),
        onBack: () => goto({ at: 'profile' }),
      });
    }

    return renderProfile({
      session,
      onOpenReview: () => goto({ at: 'picker' }),
      onOpenCareer: () => goto({ at: 'career' }),
    });
  }

  render();
}

void boot();

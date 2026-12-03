import { attachThumb } from '../components/thumb.js';

/**
 * SETTINGS. Sound, theme, and the profile on disk: where it lives, its backups, export and import, and
 * the delete behind a typed phrase. Offsuit makes no network requests, and this screen says so.
 */

/**
 * A local mirror of main's `settings:read` reply. Declared here rather than imported from src/main: the
 * renderer must not pull a module that imports electron or node:fs.
 */
export interface SettingsStatus {
  readonly profile: {
    readonly path: string;
    readonly backupCount: number;
    readonly lastRecovery: string;
    /** The profile format this build writes, and the format of the file as loaded (profileSchema.ts). */
    readonly schemaVersion?: number;
    readonly fileSchemaVersion?: number;
    /** Set when this load upgraded the profile from an older format. */
    readonly migratedFrom?: number | null;
    /** The untouched copy kept from before the upgrade, when there is one. */
    readonly preMigrationCopy?: string | null;
    /** Why main refuses to save, or null. */
    readonly readOnly?: ReadOnlyReason | null;
  };
  readonly deleteConfirmPhrase: string;
  /** The chosen visual theme id (graphite default). A device preference, read from the settings file. */
  readonly theme: string;
}

export interface SettingsHandlers {
  onDeleteProfile: (confirmation: string) => void;
  onSoundCuesChange: (on: boolean) => void;
  onThemeChange: (theme: string) => void;
}

export function renderSettings(opts: {
  status: SettingsStatus;
  /** A learner preference kept in the profile. */
  soundCues: boolean;
  handlers: SettingsHandlers;
  /** Your data: export and import (components/profileTransfer.ts), built by the caller that owns the profile. */
  profileTransfer?: HTMLElement;
}): HTMLElement {
  const { status, handlers } = opts;

  const root = document.createElement('div');
  root.className = 'settings-screen';
  root.dataset.testid = 'settings-screen';

  const title = document.createElement('h1');
  title.className = 't-t2 settings-title';
  title.textContent = 'Settings';
  root.appendChild(title);
  root.appendChild(renderTheme(status.theme, handlers));
  root.appendChild(renderSoundCues(opts.soundCues, handlers));
  root.appendChild(renderPrivacy());
  root.appendChild(renderProfileSection(status, handlers, opts.profileTransfer));

  return root;
}

/** What the network seal (main/network.ts) does, in plain words. */
function renderPrivacy(): HTMLElement {
  const body = document.createElement('div');
  body.className = 'settings-block g-group settings-rows';
  body.appendChild(
    paragraph(
      'Offsuit makes no network requests. Dealing, grading, coaching and the poker math all run on this machine, and the app blocks every outbound request. Your hands and progress stay in the profile file below.',
      'privacy-statement',
    ),
  );
  return section('Privacy', body);
}

/** The .g-switch track: decoration only, so the button's text stays its On/Off label. */
function switchTrack(): HTMLElement {
  const track = document.createElement('span');
  track.className = 'g-switch-track';
  track.setAttribute('aria-hidden', 'true');
  return track;
}

function section(label: string, body: HTMLElement): HTMLElement {
  const el = document.createElement('section');
  el.className = 'settings-section';

  const heading = document.createElement('div');
  heading.className = 'stat-label';
  heading.textContent = label;
  el.appendChild(heading);
  el.appendChild(body);

  return el;
}

function paragraph(text: string, testid?: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'settings-copy';
  if (testid !== undefined) p.dataset.testid = testid;
  p.textContent = text;
  return p;
}

function renderSoundCues(soundCues: boolean, handlers: SettingsHandlers): HTMLElement {
  const body = document.createElement('div');
  body.className = 'settings-block g-group settings-rows';

  const wrap = document.createElement('div');
  wrap.className = 'settings-switch';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'g-switch settings-toggle-switch';
  button.dataset.testid = 'sound-cues-toggle';
  // A real switch: the role and aria-checked drive the kit's .g-switch (mint track when ON); the
  // visible On/Off text and the aria-label are unchanged.
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(soundCues));
  // `data-on` plus a bare On/Off label, so an e2e can read the state; the aria-label names what it controls.
  button.dataset.on = String(soundCues);
  button.textContent = soundCues ? 'On' : 'Off';
  button.appendChild(switchTrack());
  button.setAttribute('aria-label', `Play a sound on a mistake: ${soundCues ? 'on' : 'off'}`);
  button.addEventListener('click', () => handlers.onSoundCuesChange(!soundCues));
  wrap.appendChild(button);

  const note = document.createElement('span');
  note.className = 'settings-note';
  note.dataset.testid = 'sound-cues-note';
  note.textContent = soundCues
    ? 'On. A short tone plays when a decision costs chips. The verdict still shows on screen.'
    : 'Off. Verdicts are shown, never chimed.';
  wrap.appendChild(note);

  body.appendChild(wrap);
  return section('A sound on a mistake', body);
}

/**
 * The visual theme. A device/display preference with no egress — the choice is stored in the settings
 * file (not the profile) and applied as a documentElement attribute the bundled CSS keys off. Graphite
 * is the default and the value :root paints before any JS. Each option is a pressed/unpressed button so
 * an e2e can read the active theme off aria-pressed without depending on colour. The default's id stays
 * 'graphite' so saved settings keep resolving; what it paints is now the glass look (styles-glass.css).
 */
const THEME_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'graphite', label: 'Glass' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'library', label: 'Library' },
];

function renderTheme(theme: string, handlers: SettingsHandlers): HTMLElement {
  const body = document.createElement('div');
  body.className = 'settings-block g-group settings-rows';

  // One row: the note, then the segmented control (one sliding thumb under the pressed option).
  const row = document.createElement('div');
  row.className = 'settings-switch';

  const group = document.createElement('div');
  group.className = 'g-seg settings-theme';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Visual theme');
  group.dataset.testid = 'theme-select';
  group.dataset.theme = theme;

  for (const option of THEME_OPTIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.testid = `theme-option-${option.id}`;
    const active = option.id === theme;
    button.setAttribute('aria-pressed', String(active));
    button.textContent = option.label;
    button.setAttribute('aria-label', `Theme ${option.label}: ${active ? 'selected' : 'not selected'}`);
    button.addEventListener('click', () => {
      if (option.id !== theme) handlers.onThemeChange(option.id);
    });
    group.appendChild(button);
  }
  row.appendChild(group);
  attachThumb(group);

  const note = document.createElement('span');
  note.className = 'settings-note';
  note.dataset.testid = 'theme-note';
  note.textContent = 'Applies instantly and stays on this machine. Every theme is dark.';
  row.appendChild(note);
  body.appendChild(row);

  return section('Theme', body);
}

/** 1 of 6, second half — the exact allowlist, read from main, never restated. */
function renderProfileSection(status: SettingsStatus, handlers: SettingsHandlers, transfer?: HTMLElement): HTMLElement {
  const body = document.createElement('div');
  body.className = 'settings-block';

  body.appendChild(
    paragraph(
      'Your profile is written one file at a time, completely or not at all, so a crash part-way through a save cannot damage it.',
      'profile-atomic-note',
    ),
  );

  const backups = document.createElement('div');
  backups.className = 'settings-note';
  backups.dataset.testid = 'backup-count';
  backups.dataset.count = String(status.profile.backupCount);
  backups.textContent = backupLine(status.profile.backupCount);
  body.appendChild(backups);

  const readOnly = status.profile.readOnly ?? null;
  if (readOnly !== null) {
    body.appendChild(paragraph(readOnlyExplanation(readOnly, status.profile.fileSchemaVersion), 'read-only-notice'));
  } else if (status.profile.migratedFrom != null) {
    body.appendChild(
      paragraph(
        status.profile.preMigrationCopy
          ? `Your profile was upgraded to format ${status.profile.schemaVersion ?? ''} at this start. The original file was kept, untouched, next to it.`
          : `Your profile was upgraded to format ${status.profile.schemaVersion ?? ''} at this start.`,
        'migration-notice',
      ),
    );
  }

  if (status.profile.lastRecovery.startsWith('backup')) {
    body.appendChild(
      paragraph(
        'The profile could not be read at the last start, so a backup was restored. Nothing was silently reset.',
        'recovery-notice',
      ),
    );
  }

  // The Lifecycle section, stated plainly: this is what a reset is NOT.
  body.appendChild(
    paragraph(
      'Resetting a concept is not a delete and asks nothing of you: it clears a score this app worked out, and that score is worked out again from your decisions.',
      'reset-not-a-delete',
    ),
  );

  if (transfer !== undefined) body.appendChild(transfer);
  body.appendChild(renderDelete(status, handlers));

  return section('Your data', body);
}

function backupLine(count: number): string {
  if (count === 0) return 'No backup copies yet — one is kept from each save, up to three.';
  return `${count} backup cop${count === 1 ? 'y' : 'ies'} kept, of the last three versions.`;
}

/**
 * The one hard delete. Human-gated: the button stays disabled until the exact
 * phrase is typed, and main refuses the call regardless of what this screen
 * sends — the gate is not implemented here.
 */
function renderDelete(status: SettingsStatus, handlers: SettingsHandlers): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'settings-danger';
  wrap.dataset.testid = 'delete-profile';

  const warning = document.createElement('div');
  warning.className = 'settings-copy';
  warning.dataset.testid = 'delete-warning';
  warning.textContent =
    'Deleting your profile destroys your decision log and every backup of it. That log is the only thing here that cannot be rebuilt, and this is the only action in the app that cannot be undone.';
  wrap.appendChild(warning);

  const label = document.createElement('label');
  label.className = 'settings-confirm-label';
  label.textContent = `Type ${status.deleteConfirmPhrase} to confirm`;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'settings-confirm-input';
  input.dataset.testid = 'delete-confirm-input';
  input.autocomplete = 'off';
  input.spellcheck = false;
  label.appendChild(input);
  wrap.appendChild(label);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-delete-button';
  button.dataset.testid = 'delete-confirm-button';
  button.textContent = 'Delete my profile';
  button.disabled = true;
  wrap.appendChild(button);

  input.addEventListener('input', () => {
    button.disabled = input.value !== status.deleteConfirmPhrase;
  });
  button.addEventListener('click', () => handlers.onDeleteProfile(input.value));

  return wrap;
}

export type ReadOnlyReason = 'newer-version' | 'changed-elsewhere';

/** The long form of the read-only banner (main.ts shows the short one over every screen). */
export function readOnlyExplanation(reason: ReadOnlyReason, fileVersion?: number): string {
  if (reason === 'newer-version') {
    return `This profile was saved by a newer version of Offsuit${fileVersion ? ` (format ${fileVersion})` : ''}. It is open read-only: nothing you do here is saved, so the newer version's data stays exactly as it was. Open it in that version to keep practising.`;
  }
  return 'The profile file was changed by another copy of Offsuit while this one was open. To keep that copy’s progress, this one has stopped saving. Restart Offsuit to pick up the latest profile.';
}

/** The short form, for the banner. `save-failing` is the renderer's own state: writes are failing. */
export function readOnlyHeadline(reason: ReadOnlyReason | 'save-failing'): string {
  if (reason === 'newer-version') return 'Read-only: this profile is from a newer Offsuit. Nothing here is saved.';
  if (reason === 'changed-elsewhere') return 'Not saving: another copy of Offsuit changed this profile. Restart to continue.';
  return 'Not saving: the profile could not be written (is the disk full?). Free some space and keep Offsuit open: the next action saves everything.';
}

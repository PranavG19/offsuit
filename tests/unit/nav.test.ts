import { describe, expect, it } from 'vitest';
import { PROGRESS_NAV, SECTIONS, STUDY_NAV, sectionOf, subNavOf } from '../../src/renderer/nav.js';

describe('navigation', () => {
  it('has six sections, each opening on a leaf of its own', () => {
    expect(SECTIONS.map((s) => s.label)).toEqual(['Home', 'Play', 'Learn', 'Train', 'Study', 'Progress']);
    for (const s of SECTIONS) expect(sectionOf(s.leaf)).toBe(s.id);
  });

  it('puts the reference tools under Study and the record under Progress', () => {
    expect(STUDY_NAV.map((i) => i.leaf)).toEqual(['chart-bank', 'equity', 'ranges']);
    expect(PROGRESS_NAV.map((i) => i.leaf)).toEqual(['progress', 'hands']);
    for (const i of STUDY_NAV) expect(subNavOf(i.leaf)).toBe(STUDY_NAV);
    for (const i of PROGRESS_NAV) expect(subNavOf(i.leaf)).toBe(PROGRESS_NAV);
  });

  it('gives Settings no section and the plain sections no sub-nav', () => {
    expect(sectionOf('settings')).toBe(null);
    for (const leaf of ['home', 'play', 'learn', 'train', 'settings'] as const) expect(subNavOf(leaf)).toBe(null);
  });

  it('keeps every testid unique', () => {
    const ids = [...SECTIONS, ...STUDY_NAV, ...PROGRESS_NAV].map((i) => i.testid);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

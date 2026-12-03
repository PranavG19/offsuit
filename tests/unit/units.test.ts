import { describe, expect, it } from 'vitest';
import { chips, type Chips } from '../../src/core/units.js';
import { emptySession } from '../../src/core/session.js';

describe('chips are a branded number', () => {
  it('type-level: a bare number is not chips', () => {
    const bankroll: Chips = emptySession().bankroll;
    // @ts-expect-error a bare number has to go through the constructor
    const bare: Chips = 5;
    // @ts-expect-error arithmetic drops the brand
    const summed: Chips = bankroll + 1;
    void [bare, summed];
    expect(bankroll).toBe(10000);
  });

  it('runtime: chips stay finite', () => {
    expect(chips(Number.POSITIVE_INFINITY, 500)).toBe(500);
    expect(chips(-120)).toBe(-120);
  });
});

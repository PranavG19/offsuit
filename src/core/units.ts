/**
 * A branded number type, so table chips cannot be mixed up with a plain count by accident.
 *
 * **Chips** are the table bankroll (`SessionState.bankroll`). They come from pots and buy nothing.
 * A plain `number` is not assignable to the brand; the only way in is the constructor.
 */

declare const unit: unique symbol;
type Branded<B extends string> = number & { readonly [unit]: B };
/** A number that carries no unit. */
type Unbranded = number & { readonly [unit]?: never };

export type Chips = Branded<'Chips'>;

/** Chips may be any finite amount; a non-finite one is corruption and reads as `fallback`. */
export function chips(value: Unbranded, fallback: Chips | Unbranded = 0): Chips {
  return (Number.isFinite(value) ? value : fallback) as number as Chips;
}

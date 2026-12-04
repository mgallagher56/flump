import type { PotListProps, PotListRow } from "./PotList";

const noop = () => {};

const pot = (i: number): PotListRow => ({
  id: `pot-${i}`,
  name: `Pot ${i}`,
  balance: 1000 * i,
  isCurrent: i === 1,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const potListStates = {
  /** The home owner's one pot (personas.ts HOMEOWNER): no balance on the row, the hero has it. */
  owner: {
    pots: [{ id: "workplace", name: "Workplace pension", balance: 96_000, isCurrent: true }],
    onEdit: noop,
  },
  /** A current and a past pot: each with its balance. */
  twoPots: {
    pots: [
      { id: "now", name: "Workplace pot", balance: 150_000, isCurrent: true },
      { id: "old", name: "Old pot", balance: 40_000, isCurrent: false },
    ],
    onEdit: noop,
  },
  /** Ten pots: eight shown, two behind "Show all pots". */
  long: { pots: Array.from({ length: 10 }, (_, i) => pot(i + 1)), onEdit: noop },
  /** Offline: read-only rows. */
  offline: {
    pots: [
      { id: "now", name: "Workplace pot", balance: 150_000, isCurrent: true },
      { id: "old", name: "Old pot", balance: 40_000, isCurrent: false },
    ],
  },
} satisfies Record<string, PotListProps>;

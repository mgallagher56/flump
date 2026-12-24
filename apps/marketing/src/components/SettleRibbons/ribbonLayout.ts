import type { ChartTone } from "../../utils/chartTone";

export interface SettlePayment {
  from: { id: string; name: string; tone: ChartTone };
  to: { id: string; name: string };
  amount: number;
}

/** Someone who pays or is paid, down one side of the picture. */
export interface RibbonEnd {
  id: string;
  name: string;
  /** Everything they pay, or are paid. */
  total: number;
  /** The middle of their ribbons, from 0 at the top to 100. */
  middle: number;
}

export interface Ribbon {
  id: string;
  tone: ChartTone;
  /** An SVG path on a 100 by 100 box. */
  path: string;
  /** How thick it is on that box: its share of everything paid. */
  thickness: number;
}

/** The share of the height all the ribbons take together, and the space kept above and below. */
const RIBBONS = 42;
const EDGE = 8;

const round = (n: number) => Math.round(n * 100) / 100;

/** Stacks one side: each end as tall as what it pays or is paid, spread evenly down the height. */
function stackSide(ends: ReadonlyArray<{ id: string; name: string; amount: number }>, all: number) {
  const totals = new Map<string, { name: string; total: number }>();
  for (const { id, name, amount } of ends) {
    totals.set(id, { name, total: (totals.get(id)?.total ?? 0) + amount });
  }
  const space = 100 - 2 * EDGE - RIBBONS;
  const alone = totals.size === 1;
  let top = alone ? EDGE + space / 2 : EDGE;
  return Array.from(totals, ([id, { name, total }]) => {
    const height = (total / all) * RIBBONS;
    const end = { id, name, total, middle: round(top + height / 2), next: top };
    top += height + (alone ? 0 : space / (totals.size - 1));
    return end;
  });
}

/**
 * Where everyone and every ribbon goes, from the payments alone: payers on the left, those they pay
 * on the right, and each ribbon as thick as its payment's share of the whole.
 */
export function ribbonLayout(payments: ReadonlyArray<SettlePayment>): {
  payers: ReadonlyArray<RibbonEnd>;
  paid: ReadonlyArray<RibbonEnd>;
  ribbons: ReadonlyArray<Ribbon>;
} {
  const all = payments.reduce((sum, { amount }) => sum + amount, 0);
  const payers = stackSide(
    payments.map(({ from, amount }) => ({ ...from, amount })),
    all,
  );
  const paid = stackSide(
    payments.map(({ to, amount }) => ({ ...to, amount })),
    all,
  );
  const take = (side: typeof payers, id: string, thickness: number) => {
    const end = side.find((person) => person.id === id);
    const top = end?.next ?? 0;
    if (end) {
      end.next += thickness;
    }
    return round(top);
  };
  const ribbons = payments.map(({ from, to, amount }) => {
    const thickness = round((amount / all) * RIBBONS);
    const left = take(payers, from.id, thickness);
    const right = take(paid, to.id, thickness);
    const leftFoot = round(left + thickness);
    const rightFoot = round(right + thickness);
    return {
      id: `${from.id}-${to.id}`,
      tone: from.tone,
      path: `M0 ${left} C50 ${left} 50 ${right} 100 ${right} L100 ${rightFoot} C50 ${rightFoot} 50 ${leftFoot} 0 ${leftFoot}Z`,
      thickness,
    };
  });
  return { payers, paid, ribbons };
}

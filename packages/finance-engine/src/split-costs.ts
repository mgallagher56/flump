/**
 * Split costs: the sums behind a group of people sharing costs (a trip, a flat). One home for them,
 * so the phone, the website, the backend and the guest page always show the same figures.
 *
 * Amounts go in and come out in whole units of the group's one currency with at most two decimal
 * places, as everywhere in Flump. Inside, every sum is in whole pennies, so the parts of a cost add
 * up to its amount and the balances of a group add up to zero, exactly.
 *
 * It imports only `exchange-rates.ts`, which imports nothing, so the phone can load it on its own.
 */

import { crossRate } from "./exchange-rates.js";

/** `shares` also covers percentages: 60 and 40 are shares. */
export type SplitMethod = "equal" | "shares" | "exact";

/** The most shares one person can have in a cost, so every sum stays an exact integer. */
export const MAX_SHARES = 1000;

/** The largest amount one cost or payment can have: below ten billion, as the API's money rule. */
const MAX_PENNIES = 1e12;

/** One person a cost is split between, as typed. */
export interface SplitPersonInput {
  personId: string;
  /** How many shares, for `shares`: a whole number from 1 to `MAX_SHARES`. Ignored otherwise. */
  shares?: number | null;
  /** Their part, for `exact`. Zero is allowed. Ignored otherwise. */
  amount?: number | null;
}

export interface SplitCostInput {
  /**
   * The cost's own id. It decides who takes the odd penny, so the preview on a phone and the figure
   * the server saves are the same, and the pennies fall on different people from cost to cost.
   */
  costId: string;
  amount: number;
  method: SplitMethod;
  people: ReadonlyArray<SplitPersonInput>;
}

/** What one person owes towards a cost. */
export interface CostPart {
  personId: string;
  amount: number;
}

export type SplitProblem =
  /** The amount is missing, zero, negative, too large or has more than two decimal places. */
  | { code: "amount" }
  /** Nobody to split it between. */
  | { code: "nobody" }
  /** The same person twice. */
  | { code: "duplicate" }
  /** A number of shares that is not a whole number from 1 to `MAX_SHARES`. */
  | { code: "shares" }
  /** An exact part that is missing, negative or has more than two decimal places. */
  | { code: "part" }
  /** The exact parts do not add up. `left` is still to give out; below zero is too much. */
  | { code: "total"; left: number };

export type SplitResult =
  | { ok: true; parts: Array<CostPart> }
  | { ok: false; problem: SplitProblem };

/**
 * Whole pennies, or null when the value is not an amount with at most two decimal places. No upper
 * limit but the one numbers have: a balance adds up many costs, so it can pass the limit on one.
 */
function toPennies(amount: number | null | undefined): number | null {
  const pennies = Math.round((amount ?? Number.NaN) * 100);
  // The penny nearest to a two-decimal amount turns back into that same number.
  if (pennies / 100 !== amount || !Number.isSafeInteger(pennies)) {
    return null;
  }
  // A typed "-0" is zero.
  return pennies === 0 ? 0 : pennies;
}

/** The amount of one cost: above zero and below `MAX_PENNIES`. */
function toCostPennies(amount: number): number | null {
  const pennies = toPennies(amount);
  return pennies !== null && pennies > 0 && pennies < MAX_PENNIES ? pennies : null;
}

/** As `toPennies`, for figures this module was handed as already checked. */
function requirePennies(amount: number): number {
  const pennies = toPennies(amount);
  if (pennies === null) {
    throw new RangeError("Split costs: an amount must have at most two decimal places");
  }
  return pennies;
}

const toAmount = (pennies: number): number => pennies / 100;

/**
 * Plain code-unit order, the same on every device whatever its language. A list sorted by it never
 * holds the same person twice.
 */
const byId = (a: { personId: string }, b: { personId: string }): number =>
  a.personId < b.personId ? -1 : 1;

/** A steady number from a cost's id (FNV-1a, 32 bits). */
function numberFromId(id: string): number {
  let hash = 0x81_1c_9d_c5;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01_00_01_93);
  }
  return hash >>> 0;
}

/**
 * Divides `total` pennies by weight. Everyone gets their exact part rounded down; the pennies left
 * over go one each to those who lost most in the rounding, and between equals the cost's id decides.
 */
function divide(
  total: number,
  people: ReadonlyArray<{ personId: string; weight: number }>,
  costId: string,
): Array<CostPart> {
  const ordered = [...people].sort(byId);
  const allWeights = ordered.reduce((sum, person) => sum + person.weight, 0);
  const rows = ordered.map((person) => {
    const product = total * person.weight;
    const remainder = product % allWeights;
    return { personId: person.personId, pennies: (product - remainder) / allWeights, remainder };
  });
  // Always fewer than the people, as each of them lost less than a penny.
  const leftOver = total - rows.reduce((sum, row) => sum + row.pennies, 0);
  const cutOff = [...rows].sort((a, b) => b.remainder - a.remainder)[leftOver]?.remainder ?? 0;
  const takers = rows.filter((row) => row.remainder > cutOff);
  const tied = rows.filter((row) => row.remainder === cutOff);
  const first = numberFromId(costId) % tied.length;
  const inTurn = [...tied.slice(first), ...tied.slice(0, first)];
  takers.push(...inTurn.slice(0, leftOver - takers.length));
  const takesOne = new Set(takers.map((row) => row.personId));
  return rows.map((row) => ({
    personId: row.personId,
    amount: toAmount(row.pennies + (takesOne.has(row.personId) ? 1 : 0)),
  }));
}

function splitExactly(total: number, people: ReadonlyArray<SplitPersonInput>): SplitResult {
  const parts: Array<CostPart> = [];
  let given = 0;
  for (const person of people) {
    const pennies = toPennies(person.amount);
    if (pennies === null || pennies < 0) {
      return { ok: false, problem: { code: "part" } };
    }
    given += pennies;
    parts.push({ personId: person.personId, amount: toAmount(pennies) });
  }
  if (given !== total) {
    return { ok: false, problem: { code: "total", left: toAmount(total - given) } };
  }
  return { ok: true, parts: parts.sort(byId) };
}

/**
 * What each person owes towards one cost, in order of person id. The parts always add up to the
 * amount. The order the people are given in makes no difference.
 */
export function splitCost(input: SplitCostInput): SplitResult {
  const total = toCostPennies(input.amount);
  if (total === null) {
    return { ok: false, problem: { code: "amount" } };
  }
  if (input.people.length === 0) {
    return { ok: false, problem: { code: "nobody" } };
  }
  if (new Set(input.people.map((person) => person.personId)).size !== input.people.length) {
    return { ok: false, problem: { code: "duplicate" } };
  }
  if (input.method === "exact") {
    return splitExactly(total, input.people);
  }
  const weighted: Array<{ personId: string; weight: number }> = [];
  for (const { personId, shares } of input.people) {
    const weight = input.method === "equal" ? 1 : shares;
    if (
      typeof weight !== "number" ||
      !Number.isInteger(weight) ||
      weight < 1 ||
      weight > MAX_SHARES
    ) {
      return { ok: false, problem: { code: "shares" } };
    }
    weighted.push({ personId, weight });
  }
  return { ok: true, parts: divide(total, weighted, input.costId) };
}

/** The percentages typed so far, after one more. Between two people, the other takes the rest. */
export function typePercentage(
  typed: ReadonlyMap<string, number | null>,
  personIds: ReadonlyArray<string>,
  personId: string,
  percentage: number | null,
): Map<string, number | null> {
  const next = new Map(typed).set(personId, percentage);
  const [first, second] = personIds;
  if (personIds.length === 2 && first !== undefined && second !== undefined) {
    next.delete(first === personId ? second : first);
  }
  return next;
}

/** The percentages typed do not make 100, or one of them is not a percentage. */
export type PercentageProblem = { code: "percentages"; total: number } | { code: "shares" };

export interface PercentageSplit {
  /** Each person's percentage as the form shows it, and the shares it is saved as. */
  people: Array<{ personId: string; percentage: number | null; shares: number | null }>;
  problem: PercentageProblem | null;
}

function wholeParts(total: number, weights: ReadonlyArray<number>): Array<number> {
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  const rows = weights.map((weight, index) => {
    const over = (total * weight) % all;
    return { index, over, whole: (total * weight - over) / all };
  });
  const left = total - rows.reduce((sum, row) => sum + row.whole, 0);
  const takers = [...rows].sort((a, b) => b.over - a.over || a.index - b.index).slice(0, left);
  const takesOne = new Set(takers.map((row) => row.index));
  return rows.map((row) => row.whole + (takesOne.has(row.index) ? 1 : 0));
}

/** Splits 100% as typed. Everyone else shares the rest, evenly or as the cost was saved, and an unchanged split keeps its saved shares. */
export function percentageSplit(
  personIds: ReadonlyArray<string>,
  typed: ReadonlyMap<string, number | null>,
  cost: Pick<CostDetails, "method" | "parts"> | null,
): PercentageSplit {
  const saved = new Map(
    cost?.method === "shares" ? cost.parts.map((p) => [p.personId, p.shares ?? 1]) : [],
  );
  const savedTotal = [...saved.values()].reduce((sum, shares) => sum + shares, 0);
  const weightOf = (id: string): number => {
    const shares = saved.get(id);
    return shares === undefined ? savedTotal || 1 : shares * saved.size;
  };
  const given = personIds.reduce((sum, id) => sum + (typed.get(id) ?? 0), 0);
  const waiting = personIds.filter((id) => !typed.has(id));
  const rest = wholeParts(Math.max(0, 100 - given), waiting.map(weightOf));
  const isUnchanged =
    saved.size === personIds.length &&
    waiting.length === personIds.length &&
    personIds.every((id) => saved.has(id));
  const people = personIds.map((personId) => {
    const own = typed.get(personId);
    const percentage = own === undefined ? (rest[waiting.indexOf(personId)] ?? 0) : own;
    return {
      personId,
      percentage,
      shares: isUnchanged ? (saved.get(personId) ?? null) : percentage,
    };
  });
  const total = people.reduce((sum, p) => sum + (p.percentage ?? 0), 0);
  if (isUnchanged || people.length === 0) {
    return { people, problem: null };
  }
  if (total !== 100 && people.every((p) => p.percentage !== null)) {
    return { people, problem: { code: "percentages", total } };
  }
  return { people, problem: people.some((p) => !p.percentage) ? { code: "shares" } : null };
}

/** Six decimal places: £1 is €1.163421. */
const RATE_STEPS = 1_000_000;

/**
 * A cost in another currency, in the group's currency, to the nearest penny (half a penny goes up).
 * `rate` is how much of the other currency one unit of the group's buys, the way people read it:
 * £1 is €1.16, so the rate is 1.16. It has at most six decimal places. Null when either figure is
 * not usable, or it comes to nothing.
 */
export function convertCost(originalAmount: number, rate: number): number | null {
  const original = toCostPennies(originalAmount);
  const steps = Math.round(rate * RATE_STEPS);
  if (
    original === null ||
    steps <= 0 ||
    steps / RATE_STEPS !== rate ||
    !Number.isSafeInteger(steps)
  ) {
    return null;
  }
  // original / rate + 1/2, rounded down, as one fraction of whole numbers. Dividing by the rate
  // itself would lose the half: 7p at 0.56 is 12.5p, and 7 / 0.56 is 12.499999999999998.
  // BigInt, because rupiah and dong amounts take `top` past the whole numbers a double can hold.
  const top = BigInt(2 * original) * BigInt(RATE_STEPS) + BigInt(steps);
  const pennies = Number(top / BigInt(2 * steps));
  return pennies > 0 && pennies < MAX_PENNIES ? toAmount(pennies) : null;
}

/** A saved cost: who paid it, and the parts `splitCost` gave. */
export interface GroupCost {
  paidBy: string;
  amount: number;
  parts: ReadonlyArray<CostPart>;
}

/** Money one person in the group has given another to settle up. */
export interface GroupPayment {
  from: string;
  to: string;
  amount: number;
}

export interface PersonBalance {
  personId: string;
  /** What they paid out for the group's costs. */
  paid: number;
  /** Their own cost: their part of everything, whoever paid. */
  cost: number;
  /** Above zero they are owed this much; below zero they owe it; zero is settled. */
  balance: number;
}

/**
 * Where everyone in a group stands, in the order of `personIds`. The balances always add up to
 * zero. Throws when a cost or payment names someone outside the group, or a cost's parts do not add
 * up to it: either would show figures that cannot be right.
 */
export function groupBalances(
  personIds: ReadonlyArray<string>,
  costs: ReadonlyArray<GroupCost>,
  payments: ReadonlyArray<GroupPayment>,
): Array<PersonBalance> {
  const rows = new Map(personIds.map((id) => [id, { paid: 0, cost: 0, settled: 0 }]));
  const rowOf = (personId: string) => {
    const row = rows.get(personId);
    if (!row) {
      throw new RangeError("Split costs: a cost or payment names someone outside the group");
    }
    return row;
  };
  for (const cost of costs) {
    const total = requirePennies(cost.amount);
    rowOf(cost.paidBy).paid += total;
    let given = 0;
    for (const part of cost.parts) {
      const pennies = requirePennies(part.amount);
      rowOf(part.personId).cost += pennies;
      given += pennies;
    }
    if (given !== total) {
      throw new RangeError("Split costs: a cost's parts do not add up to its amount");
    }
  }
  for (const payment of payments) {
    const pennies = requirePennies(payment.amount);
    rowOf(payment.from).settled += pennies;
    rowOf(payment.to).settled -= pennies;
  }
  return Array.from(rows, ([personId, row]) => ({
    personId,
    paid: toAmount(row.paid),
    cost: toAmount(row.cost),
    balance: toAmount(row.paid - row.cost + row.settled),
  }));
}

interface Side {
  personId: string;
  pennies: number;
}

const largestFirst = (a: Side, b: Side): number => b.pennies - a.pennies || byId(a, b);

/**
 * One way to settle a group: a short list of payments that brings every balance to zero, never more
 * than one fewer than the people in it. People who owe exactly what someone is owed are matched
 * first, then the largest of each side. The same balances always give the same list, whatever order
 * they come in. Empty when everyone is settled.
 */
export function settleUp(
  balances: ReadonlyArray<Pick<PersonBalance, "personId" | "balance">>,
): Array<GroupPayment> {
  const all = balances.map(({ personId, balance }) => ({
    personId,
    pennies: requirePennies(balance),
  }));
  if (all.reduce((sum, side) => sum + side.pennies, 0) !== 0) {
    throw new RangeError("Split costs: the balances do not add up to zero");
  }
  const owed = all.filter((side) => side.pennies > 0).sort(largestFirst);
  const owing = all
    .flatMap(({ personId, pennies }) => (pennies < 0 ? [{ personId, pennies: -pennies }] : []))
    .sort(largestFirst);

  const payments: Array<GroupPayment> = [];
  const pay = (from: Side, to: Side): void => {
    const pennies = Math.min(from.pennies, to.pennies);
    from.pennies -= pennies;
    to.pennies -= pennies;
    payments.push({ from: from.personId, to: to.personId, amount: toAmount(pennies) });
  };

  for (const from of owing) {
    const match = owed.find((to) => to.pennies === from.pennies);
    if (match) {
      pay(from, match);
    }
  }
  for (;;) {
    // Sorted again each time: a payment changes who is owed, or owes, the most.
    const from = owing.sort(largestFirst)[0];
    const to = owed.sort(largestFirst)[0];
    if (!from?.pennies || !to?.pennies) {
      return payments;
    }
    pay(from, to);
  }
}

/** What a group's page needs to know about it: the API's group fits as it is. */
export interface GroupForStanding {
  you: string;
  people: ReadonlyArray<{ id: string }>;
  costs: ReadonlyArray<GroupCost>;
  payments: ReadonlyArray<GroupPayment>;
}

export interface GroupStanding {
  /** Everyone's balance, in the order of the group's people. */
  balances: Array<PersonBalance>;
  /** The reader's own line. */
  you: PersonBalance;
  /** Everything the group has spent. */
  total: number;
  /** One way to settle up. Empty when nobody owes anything. */
  toSettle: Array<GroupPayment>;
  /** There are costs, and everyone is at zero. */
  allSettled: boolean;
}

/** Where a group and its reader stand, the same on every screen. */
export function groupStanding(group: GroupForStanding): GroupStanding {
  const balances = groupBalances(
    group.people.map((person) => person.id),
    group.costs,
    group.payments,
  );
  const you = balances.find((row) => row.personId === group.you);
  if (!you) {
    throw new RangeError("Split costs: the reader is not in the group");
  }
  const toSettle = settleUp(balances);
  return {
    balances,
    you,
    total: toAmount(group.costs.reduce((sum, cost) => sum + requirePennies(cost.amount), 0)),
    toSettle,
    allSettled: group.costs.length > 0 && toSettle.length === 0,
  };
}

/** What decides which changes a group's page offers: the API's group fits as it is. */
export interface GroupForChanges {
  you: string;
  people: ReadonlyArray<{ id: string; hasFlump: boolean }>;
  costs: ReadonlyArray<GroupCost>;
  payments: ReadonlyArray<GroupPayment>;
}

export interface GroupChanges {
  /** In a cost or a payment, so they cannot be taken out again. */
  inUse: ReadonlySet<string>;
  /** No amount has ever been typed in the group's currency, so it can still change. */
  canChangeCurrency: boolean;
  /** Nobody else has a Flump account, so the reader leaving deletes the group. */
  leavingDeletes: boolean;
}

/** `activity` tells of a deleted cost, whose amount comes back when it is put back. */
export function groupChanges(
  group: GroupForChanges,
  activity: ReadonlyArray<{ costId?: string | null }>,
): GroupChanges {
  return {
    inUse: new Set([
      ...group.costs.flatMap((cost) => [cost.paidBy, ...cost.parts.map((part) => part.personId)]),
      ...group.payments.flatMap((payment) => [payment.from, payment.to]),
    ]),
    canChangeCurrency:
      group.costs.length === 0 &&
      group.payments.length === 0 &&
      activity.every((line) => (line.costId ?? null) === null),
    leavingDeletes: !group.people.some((person) => person.hasFlump && person.id !== group.you),
  };
}

/** The rate last used for a currency in this group, typed or looked up. */
export function lastRate(
  costs: ReadonlyArray<{
    original?: { currency: string; rate?: number | null } | null;
    createdAt: string;
  }>,
  currency: string,
): number | null {
  let latest: { rate: number; at: string } | null = null;
  for (const { original, createdAt } of costs) {
    const rate = original?.currency === currency ? (original.rate ?? null) : null;
    if (rate !== null && (latest === null || createdAt > latest.at)) {
      latest = { rate, at: createdAt };
    }
  }
  return latest?.rate ?? null;
}

/** Whether a day's rates can be had: those from more than `limit` days ago cannot. */
export const hasRatesFor = (day: string, today: string, limit: number): boolean =>
  Date.parse(today) - Date.parse(day) <= limit * 86_400_000;

/** A day's rates as asked for: still on their way, here, or not to be had. */
export type RatesLookup =
  | "looking"
  | { day?: string | null; rates?: Readonly<Record<string, number>> | null }
  | null;

/** The rate a cost form shows, and where it came from, so the form can say so. */
export type OfferedRate =
  | { from: "typed"; rate: number | null }
  | { from: "looking"; rate: null }
  | { from: "day"; rate: number; day: string }
  | { from: "last"; rate: number }
  | { from: "nowhere"; rate: null };

/**
 * What a cost form starts a conversion from: what was typed, else the day's rate, else the rate last
 * used in the group. `typed` is null until the person changes the rate, so a rate they cleared to
 * type another does not come back.
 */
export function offeredRate({
  typed,
  lookup,
  costs,
  group,
  other,
}: {
  typed: { rate: number | null } | null;
  lookup: RatesLookup;
  costs: Parameters<typeof lastRate>[0];
  group: string;
  other: string;
}): OfferedRate {
  if (typed) {
    return { from: "typed", rate: typed.rate };
  }
  if (lookup === "looking") {
    return { from: "looking", rate: null };
  }
  const { day = null, rates = null } = lookup ?? {};
  const found = rates ? crossRate(rates, group, other) : null;
  if (day !== null && found !== null) {
    return { from: "day", rate: found, day };
  }
  const last = lastRate(costs, other);
  return last === null ? { from: "nowhere", rate: null } : { from: "last", rate: last };
}

/** What an edit can change in a saved cost. */
export interface CostDetails {
  what: string;
  amount: number;
  original?: { amount: number; currency: string; rate?: number | null } | null;
  paidBy: string;
  date: string;
  method: SplitMethod;
  parts: ReadonlyArray<{ personId: string; amount: number; shares?: number | null }>;
}

/** A cost as the form has it. */
export interface TypedCost extends Omit<CostDetails, "parts"> {
  people: ReadonlyArray<SplitPersonInput>;
}

const partsOf = (people: ReadonlyArray<SplitPersonInput>) =>
  people.map((p) => ({
    personId: p.personId,
    amount: p.amount ?? 0,
    shares: p.shares ?? null,
  }));

const priceKey = ({ amount, original }: Pick<CostDetails, "amount" | "original">): string =>
  [amount, original?.amount, original?.currency, original?.rate].join(" ");

const splitKey = ({ method, parts }: Pick<CostDetails, "method" | "parts">): string =>
  parts
    .map(
      (p) => `${method} ${p.personId} ${{ equal: "", shares: p.shares, exact: p.amount }[method]}`,
    )
    .sort()
    .join(", ");

/**
 * What a cost form goes on from when somebody else changed the cost while it was open: what was
 * changed in the form stays, and everything else is as they left it. The price is one thing, and so
 * is who it is split between and how.
 */
export function keepTyped<Cost extends CostDetails>(
  opened: Cost,
  latest: Cost,
  { people, ...typed }: TypedCost,
): Cost {
  const parts = partsOf(people);
  const price = priceKey(typed) === priceKey(opened) ? latest : typed;
  const split = { method: typed.method, parts };
  const { method, parts: kept } = splitKey(split) === splitKey(opened) ? latest : split;
  return {
    ...latest,
    what: typed.what === opened.what ? latest.what : typed.what,
    paidBy: typed.paidBy === opened.paidBy ? latest.paidBy : typed.paidBy,
    date: typed.date === opened.date ? latest.date : typed.date,
    amount: price.amount,
    original: price.original ?? null,
    method,
    parts: kept,
  };
}

/** Whether two adds are of the same cost, whatever their ids: one tried again after a lost answer. */
export const isSameCost = (a: TypedCost, b: TypedCost): boolean => {
  const key = ({ what, paidBy, date, method, people, ...price }: TypedCost) =>
    JSON.stringify([
      what,
      paidBy,
      date,
      priceKey(price),
      splitKey({
        method,
        parts: partsOf(people),
      }),
    ]);
  return key(a) === key(b);
};

/** An add that has been sent and is not known to be saved. */
export interface SentAdd<Form> {
  /** The form that sent it. */
  form: Form;
  cost: TypedCost & { id: string };
  /** Flump turned it down: what that form sends goes under this id, unless the cost is there. */
  instead?: string;
}

/** The adds not known to be saved, after one was sent or answered. */
export function sentAdds<Form>(
  adds: ReadonlyArray<SentAdd<Form>>,
  add: SentAdd<Form>,
  answer: "none" | "saved" | "refused",
  newId: () => string,
): Array<SentAdd<Form>> {
  const others = adds.filter((a) => a.cost.id !== add.cost.id && a.form !== add.form);
  if (answer === "saved") {
    return adds.filter((a) => a.cost.id !== add.cost.id);
  }
  return [...others, answer === "refused" ? { ...add, instead: newId() } : add];
}

/**
 * The id a new cost goes under: its form's own, unless it may have been sent before. What a form
 * sends again, or a new form has typed again the same, keeps its first id, so an answer lost on the
 * way never adds a cost twice. One that is there to see is typed again on purpose.
 */
export function addIdFor<Form>(
  adds: ReadonlyArray<SentAdd<Form>>,
  form: Form,
  typed: TypedCost & { id: string },
  costs: ReadonlyArray<{ id: string }>,
): string {
  const isThere = (add: SentAdd<Form>) => costs.some((c) => c.id === add.cost.id);
  const own = adds.find((a) => a.form === form);
  if (own) {
    return own.instead && !isThere(own) ? own.instead : own.cost.id;
  }
  const again = adds.find((a) => !a.instead && !isThere(a) && isSameCost(a.cost, typed));
  return again?.cost.id ?? typed.id;
}

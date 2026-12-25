import { drawnParts, shareOfTotal } from "../share-of-total.js";
import type { HeldGroup } from "../snapshot-holdings.js";
import { squareBlocks } from "./block-layout.js";
import type { BlockPlace } from "./block-layout.js";
import {
  accountMonths,
  accountParts,
  amountsToday,
  groupParts,
  groupTotals,
  HOME_CHART_GROUPS,
  isOwedGroup,
  monthsCovered,
  partsOverMonths,
  totalOwed,
  totalOwned,
  withoutLeftOut,
} from "./groups.js";
import type { AccountMonth, HomeChartGroup } from "./groups.js";
import { emptyChart, FEWEST_MONTHS, roundPennies, sumOf } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartMonth,
  HomeChartPart,
  HomeChartResult,
} from "./types.js";

export interface PieSlice {
  key: string;
  amount: number;
  /** "30%", "<1%". */
  share: string;
  /** Where the slice starts and ends, from 0 to 1, clockwise from the top. */
  start: number;
  end: number;
}

export interface PieFigures extends HomeChartResult<"pie"> {
  /**
   * What the slices add up to: a month's money in, a month's money out, the parts of it the person
   * counts, or what is owned today.
   */
  of: "moneyIn" | "moneyOut" | "someOut" | "owned";
  total: number;
  slices: Array<PieSlice>;
  /** The largest slice that is a use of the money, so never what is left over. */
  largest: PieSlice;
}

/** The slices of a pie in the order given, or null when nothing has an amount. */
export function pieOf(
  amounts: ReadonlyArray<{ key: string; amount: number }>,
): Pick<PieFigures, "total" | "slices" | "largest"> | null {
  const drawn = amounts.filter(({ amount }) => amount > 0);
  const total = sumOf(drawn.map(({ amount }) => amount));
  const ends = drawnParts(drawn.map(({ amount }) => amount));
  const slices = drawn.map(({ key, amount }, i): PieSlice => ({
    key,
    amount,
    share: shareOfTotal(amount, total)?.label ?? "",
    start: ends[i - 1] ?? 0,
    end: ends[i] ?? 1,
  }));
  const uses = slices.filter(({ key }) => key !== "leftOver");
  const first = uses[0] ?? slices[0];
  return first
    ? {
        total,
        slices,
        largest: uses.reduce((most, slice) => (slice.amount > most.amount ? slice : most), first),
      }
    : null;
}

/** What a chart of what is owned leaves out: a debt would not be in it anyway. */
const heldNotCounted = ({ netWorthLeftOut }: HomeChartSavedData) =>
  netWorthLeftOut.filter(
    (kind) => kind === "property" || kind === "pension" || kind === "childSavings",
  );

/** Why nothing owned can be drawn: no account, or none that net worth counts. */
const noneHeld = (data: HomeChartSavedData) =>
  heldNotCounted(data).length > 0 ? "notCounted" : "accounts";

/** What is owned today, by kind of account. */
export function selectAccountsPie(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): PieFigures | HomeChartEmpty {
  const owned = amountsToday(data).filter(({ group, value }) => !isOwedGroup(group) && value > 0);
  const parts = groupParts(owned);
  const pie = pieOf(
    groupTotals(withoutLeftOut(owned, choice)).map(({ group, total }) => ({
      key: group,
      amount: total,
    })),
  );
  return pie
    ? { kind: "pie", of: "owned", parts, notCounted: heldNotCounted(data), ...pie }
    : emptyChart(parts.length > 0 ? "leftOut" : noneHeld(data), parts);
}

export interface ChartLine {
  key: "netWorth" | HomeChartGroup;
  owed: boolean;
  /** One for each month. */
  values: Array<number>;
  change: number;
}

export interface LineFigures extends HomeChartResult<"line"> {
  months: Array<{ month: HomeChartMonth; carried: boolean }>;
  /** Largest now first, at most `MAX_LINES`. */
  lines: Array<ChartLine>;
  /** The smaller kinds past `MAX_LINES`, for the table alone. */
  others: Array<ChartLine>;
}

/** The most lines one chart draws, on a phone as on the web, so both say the same (UX C3). */
const MAX_LINES = 3;

const lineOf = (key: ChartLine["key"], owed: boolean, values: Array<number>): ChartLine => ({
  key,
  owed,
  values,
  change: roundPennies((values.at(-1) ?? 0) - (values[0] ?? 0)),
});

const groupLine = (group: HomeChartGroup, months: ReadonlyArray<AccountMonth>): ChartLine =>
  lineOf(
    group,
    isOwedGroup(group),
    months.map(({ amounts }) =>
      sumOf(amounts.filter((a) => a.group === group).map(({ value }) => value)),
    ),
  );

/** Every part in the months a chart covers, left out or not. */
const partsOverTime = (
  data: HomeChartSavedData,
  { months }: HomeChartChoice,
  by: "group" | "account",
): Array<HomeChartPart> => partsOverMonths(accountMonths(data, { leftOut: [], months }) ?? [], by);

export function selectLine(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): LineFigures | HomeChartEmpty {
  if (choice.source === "netWorth") {
    const covered = monthsCovered(data.series, choice.months ?? null);
    return covered && covered.length >= FEWEST_MONTHS
      ? {
          kind: "line",
          parts: [],
          notCounted: data.netWorthLeftOut,
          months: covered.map(({ month, allCarried }) => ({ month, carried: allCarried })),
          lines: [
            lineOf(
              "netWorth",
              false,
              covered.map(({ netWorth }) => netWorth),
            ),
          ],
          others: [],
        }
      : emptyChart("threeMonths");
  }
  const parts = partsOverTime(data, choice, "group");
  const months = accountMonths(data, choice);
  if (!months || months.length < FEWEST_MONTHS) {
    return emptyChart("threeMonths", parts);
  }
  const lines = HOME_CHART_GROUPS.map((group) => groupLine(group, months))
    .filter(({ values }) => values.some((value) => value > 0))
    .sort((a, b) => (b.values.at(-1) ?? 0) - (a.values.at(-1) ?? 0));
  if (lines.length === 0) {
    return emptyChart("leftOut", parts);
  }
  return {
    kind: "line",
    parts,
    notCounted: data.netWorthLeftOut,
    months: months.map(({ month, carried }) => ({ month, carried })),
    lines: lines.slice(0, MAX_LINES),
    others: lines.slice(MAX_LINES),
  };
}

export interface MovedStep {
  key: HomeChartGroup;
  /** What it did to net worth: less owed adds to it. */
  effect: number;
  /** Where the step starts and ends, carrying on from the one before. */
  from: number;
  to: number;
}

export interface StepsFigures extends HomeChartResult<"steps"> {
  fromMonth: HomeChartMonth;
  toMonth: HomeChartMonth;
  steps: Array<MovedStep>;
  /** The steps added up: the whole change in net worth when nothing is left out. */
  change: number;
  /** An account came or went in the months covered, so part of a step is its whole balance. */
  accountsChanged: boolean;
}

/** What each kind of account did to net worth, one after another. */
export function selectSteps(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): StepsFigures | HomeChartEmpty {
  const parts = partsOverTime(data, choice, "group");
  const months = accountMonths(data, choice);
  const first = months?.[0];
  const last = months?.at(-1);
  if (!first || !last) {
    return emptyChart("months", parts);
  }
  if (first.amounts.length === 0 && last.amounts.length === 0) {
    return emptyChart("leftOut", parts);
  }
  let at = 0;
  const steps = HOME_CHART_GROUPS.flatMap((group): Array<MovedStep> => {
    const { change } = groupLine(group, [first, last]);
    const effect = isOwedGroup(group) ? -change : change;
    if (effect === 0) {
      return [];
    }
    const from = at;
    at = roundPennies(at + effect);
    return [{ key: group, effect, from, to: at }];
  });
  const before = new Set(first.amounts.map(({ accountId }) => accountId));
  return {
    kind: "steps",
    parts,
    notCounted: data.netWorthLeftOut,
    fromMonth: first.month,
    toMonth: last.month,
    steps,
    change: at,
    accountsChanged:
      before.size !== last.amounts.length ||
      last.amounts.some(({ accountId }) => !before.has(accountId)),
  };
}

export interface OwnAndOweFigures extends HomeChartResult<"ownAndOwe"> {
  months: Array<{ month: HomeChartMonth; carried: boolean; own: number; owe: number }>;
  ownChange: number;
  oweChange: number;
}

export function selectOwnAndOwe(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): OwnAndOweFigures | HomeChartEmpty {
  const parts = partsOverTime(data, choice, "group");
  const months = accountMonths(data, choice)?.map(({ month, carried, amounts }) => ({
    month,
    carried,
    own: totalOwned(amounts),
    owe: totalOwed(amounts),
  }));
  const first = months?.[0];
  const last = months?.at(-1);
  if (!months || !first || !last || months.length < FEWEST_MONTHS) {
    return emptyChart("threeMonths", parts);
  }
  if (months.every(({ own, owe }) => own === 0 && owe === 0)) {
    return emptyChart("leftOut", parts);
  }
  return {
    kind: "ownAndOwe",
    parts,
    notCounted: data.netWorthLeftOut,
    months,
    ownChange: roundPennies(last.own - first.own),
    oweChange: roundPennies(last.owe - first.owe),
  };
}

export interface AssetBlock extends BlockPlace {
  /** An account's id, or "home" for property less its mortgages, or "rest" for the small ones. */
  key: string;
  /** An account's own name. Null for "home" and "rest". */
  name: string | null;
  group: HeldGroup | null;
  amount: number;
}

export interface BlocksFigures extends HomeChartResult<"blocks"> {
  total: number;
  blocks: Array<AssetBlock>;
  /** Mortgages were taken off the property. */
  lessMortgage: boolean;
  /** The mortgages are at least what the property is worth, so it has no block. */
  noEquity: boolean;
}

/** Property is one block, so seven more keep the chart to eight. */
const MAX_ACCOUNT_BLOCKS = 7;

interface BlockAmount {
  key: string;
  name: string | null;
  group: HeldGroup | null;
  amount: number;
}

const isHeld = (group: HomeChartGroup): group is HeldGroup => !isOwedGroup(group);

/** What is owned, one block for each account sized by its amount, with mortgages taken off property. */
export function selectBlocks(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): BlocksFigures | HomeChartEmpty {
  const today = amountsToday(data).filter(
    ({ group, value }) => value > 0 && (isHeld(group) || group === "mortgages"),
  );
  const parts = accountParts(today);
  const counted = withoutLeftOut(today, choice);
  const amountIn = (group: HomeChartGroup) =>
    sumOf(counted.filter((a) => a.group === group).map(({ value }) => value));
  const mortgages = amountIn("mortgages");
  const worth = amountIn("property");
  const property = roundPennies(worth - mortgages);
  const noEquity = worth > 0 && property <= 0;
  const accounts = counted
    .flatMap(({ accountId, name, group, value }): Array<BlockAmount> =>
      isHeld(group) && group !== "property" ? [{ key: accountId, name, group, amount: value }] : [],
    )
    .sort((a, b) => b.amount - a.amount);
  const fits = accounts.length <= MAX_ACCOUNT_BLOCKS;
  const shown = fits ? accounts : accounts.slice(0, MAX_ACCOUNT_BLOCKS - 1);
  const rest = sumOf(accounts.slice(shown.length).map(({ amount }) => amount));
  const amounts: Array<BlockAmount> = [
    ...[
      ...(property > 0
        ? [{ key: "home", name: null, group: "property" as const, amount: property }]
        : []),
      ...shown,
    ].sort((a, b) => b.amount - a.amount),
    ...(rest > 0 ? [{ key: "rest", name: null, group: null, amount: rest }] : []),
  ];
  if (amounts.length === 0) {
    const anyHeld = parts.some(({ owed }) => !owed);
    return emptyChart(noEquity ? "noEquity" : anyHeld ? "leftOut" : noneHeld(data), parts);
  }
  const places = squareBlocks(amounts.map(({ amount }) => amount));
  return {
    kind: "blocks",
    parts,
    notCounted: heldNotCounted(data),
    total: sumOf(amounts.map(({ amount }) => amount)),
    blocks: amounts.flatMap((block, i) => {
      const place = places[i];
      return place ? [{ ...block, ...place }] : [];
    }),
    lessMortgage: mortgages > 0 && property > 0,
    noEquity,
  };
}

export interface ThenAndNowPair {
  accountId: string;
  name: string;
  group: HomeChartGroup;
  owed: boolean;
  before: number;
  now: number;
  change: number;
}

export interface ThenAndNowFigures extends HomeChartResult<"thenAndNow"> {
  fromMonth: HomeChartMonth;
  toMonth: HomeChartMonth;
  pairs: Array<ThenAndNowPair>;
  /**
   * How many accounts are not compared: there was no room, or the account went from held to owed (a
   * current account now overdrawn), which one line of amounts cannot show.
   */
  notDrawn: number;
  /** Accounts added or closed in between, which have a balance on only one of the two dates. */
  atOneEnd: number;
  /** The highest amount, before or now. */
  highest: number;
}

/** The most accounts one chart compares. */
const MAX_PAIRS = 6;

/** Each account's balance at the start of the months covered beside its balance now. */
export function selectThenAndNow(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): ThenAndNowFigures | HomeChartEmpty {
  const parts = partsOverTime(data, choice, "account");
  const months = accountMonths(data, choice);
  const first = months?.[0];
  const last = months?.at(-1);
  if (!first || !last) {
    return emptyChart("months", parts);
  }
  const before = new Map(first.amounts.map((amount) => [amount.accountId, amount]));
  const inBoth = last.amounts.filter(({ accountId, value }) => {
    const then = before.get(accountId)?.value;
    return then !== undefined && (then > 0 || value > 0);
  });
  const pairs = inBoth
    .flatMap(({ accountId, name, group, value }): Array<ThenAndNowPair> => {
      const start = before.get(accountId);
      const then = start?.value ?? 0;
      return !start || isOwedGroup(start.group) !== isOwedGroup(group)
        ? []
        : [
            {
              accountId,
              name,
              group,
              owed: isOwedGroup(group),
              before: then,
              now: value,
              change: roundPennies(value - then),
            },
          ];
    })
    .sort(
      (a, b) =>
        Number(a.owed) - Number(b.owed) || b.now - a.now || a.name.localeCompare(b.name, "en-GB"),
    );
  if (pairs.length === 0) {
    return emptyChart(last.amounts.length > 0 ? "months" : "leftOut", parts);
  }
  const drawn = pairs.slice(0, MAX_PAIRS);
  const isStillThere = new Set(last.amounts.map(({ accountId }) => accountId));
  const atOneEnd = [
    ...first.amounts.filter(({ accountId }) => !isStillThere.has(accountId)),
    ...last.amounts.filter(({ accountId }) => !before.has(accountId)),
  ].filter(({ value }) => value > 0).length;
  return {
    kind: "thenAndNow",
    parts,
    notCounted: data.netWorthLeftOut,
    fromMonth: first.month,
    toMonth: last.month,
    pairs: drawn,
    notDrawn: inBoth.length - drawn.length,
    atOneEnd,
    highest: Math.max(...drawn.flatMap(({ before: then, now }) => [then, now])),
  };
}

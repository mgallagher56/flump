import {
  closedMonthOf,
  countsTowardNetWorth,
  getUkCalendarDate,
  MCP_NOTICE,
  PortfolioSnapshot,
  resolveSnapshotNetWorthScope,
  selectNetWorthSeries,
} from "@flump/finance-engine";
import type { NetWorthBasis, RawAccount, ResolvedAccount } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { monthIndex, monthLabel, parseMonth } from "../../provider/in-memory.js";
import type { AccountSnapshotRow } from "../../types.js";
import {
  ACCOUNT_CATEGORIES,
  CHILD_SAVINGS_NOTE,
  indexAccounts,
  NET_WORTH_LEFT_OUT_VALUES,
  round2,
} from "./common.js";
import type { Missing } from "./common.js";

/** Most periods one series may have; past this the caller must widen the interval or narrow the range. */
const MAX_PERIODS = 120;
/** Most points in one response page, across all series (detailed points carry more fields). */
const MAX_POINTS_PER_PAGE = { concise: 140, detailed: 100 } as const;

const MONTH = z
  .string()
  .regex(/^(19|2[01])\d{2}-(0[1-9]|1[0-2])$/, "Use YYYY-MM from 1900 to 2199, such as 2025-04");

const point = z.object({
  /** "YYYY-MM", "YYYY-Qn" or "YYYY". */
  period: z.string(),
  /** The chosen metric; null for a delta with no earlier value. */
  value: z.number().nullable(),
  /** True when an amount other than zero behind this point is carried forward, not recorded. */
  carriedForward: z.boolean(),
  /** How many accounts behind this point carry an amount other than zero forward. */
  accountsCarried: z.number(),
  /** How many accounts are behind this point. */
  accountsTotal: z.number(),
  /** Source of the recorded row(s) behind the value, or "mixed". */
  source: z.string(),
  /** Detailed format, delta metrics only: the balance at the end of the period. */
  balance: z.number().optional(),
  /** Present when the range cuts the quarter or year short, so it covers fewer months. */
  partial: z.literal(true).optional(),
  /** Delta metrics: accounts in the group with no value before the period, whose whole balance is in the change. */
  accountsAdded: z.number().optional(),
});

const result = z.object({
  from: z.string(),
  to: z.string(),
  groupBy: z.enum(["account", "category", "total"]),
  metric: z.enum(["balance", "delta", "pctDelta"]),
  interval: z.enum(["month", "quarter", "year"]),
  series: z.array(
    z.object({
      /** Short account id, category name, or "total". */
      key: z.string(),
      label: z.string(),
      category: z.enum(ACCOUNT_CATEGORIES).optional(),
      /** Values are amounts owed: a falling value is a smaller debt. */
      isLiability: z.boolean(),
      points: z.array(point),
    }),
  ),
  seriesCount: z.number(),
  page: z.number(),
  totalPages: z.number(),
  /**
   * What the net-worth total leaves out under the user's choices, in display order;
   * homeValueMissing means a mortgage counts with no home value saved.
   */
  netWorthLeavesOut: z.array(z.enum(NET_WORTH_LEFT_OUT_VALUES)),
  notes: z.array(z.string()),
});

type Interval = "month" | "quarter" | "year";

interface Period {
  label: string;
  /** First and last month index of the period, clipped to the requested range. */
  start: number;
  end: number;
  /** True when the range clips the period's natural start or end. */
  partial: boolean;
}

function periods(from: number, to: number, interval: Interval): Array<Period> {
  const out: Array<Period> = [];
  let cursor = from;
  while (cursor <= to) {
    const year = Math.floor(cursor / 12);
    const month = cursor % 12;
    let naturalStart: number;
    let naturalEnd: number;
    let label: string;
    if (interval === "month") {
      naturalStart = cursor;
      naturalEnd = cursor;
      label = monthLabel(cursor);
    } else if (interval === "quarter") {
      const q = Math.floor(month / 3);
      naturalStart = year * 12 + q * 3;
      naturalEnd = naturalStart + 2;
      label = `${year}-Q${q + 1}`;
    } else {
      naturalStart = year * 12;
      naturalEnd = year * 12 + 11;
      label = String(year);
    }
    const end = Math.min(naturalEnd, to);
    out.push({ label, start: cursor, end, partial: cursor !== naturalStart || end !== naturalEnd });
    cursor = end + 1;
  }
  return out;
}

/** Sources the E30 CHECK allows (plus `agent`, a committed import, E17 PR C); anything else is "other", never echoed. */
export const SNAPSHOT_SOURCES = [
  "onboarding",
  "manual",
  "connected",
  "backfill",
  "agent",
  "confirmed",
  "calculated",
] as const;

export function safeSnapshotSource(source: string): string {
  return (SNAPSHOT_SOURCES as ReadonlyArray<string>).includes(source) ? source : "other";
}

function periodCount(from: number, to: number, interval: Interval): number {
  if (interval === "month") {
    return to - from + 1;
  }
  const size = interval === "quarter" ? 3 : 12;
  return Math.floor(to / size) - Math.floor(from / size) + 1;
}

interface Cell {
  value: number;
  carried: boolean;
  source: string;
}

/**
 * month index -> account id -> value, from the E30 selector (carry-forward, liabilities as owed).
 * When `to` is the current Europe/London month, an account with no row that month shows its saved
 * balance, as on the web history page, so the range ends on the figures every other page shows.
 * A joint account (E34) counts at the user's share in every month, as `nominalBalance` does.
 */
function buildGrid(
  accounts: ReadonlyArray<ResolvedAccount>,
  saved: ReadonlyMap<string, RawAccount>,
  rows: ReadonlyArray<AccountSnapshotRow>,
  to: number,
  basis: NetWorthBasis,
): Map<number, Map<string, Cell>> {
  const currentMonth = parseMonth(getUkCalendarDate(new Date()).slice(0, 7));
  // The whole saved balance: the selector applies the share, so `nominalBalance` (already shared)
  // would count it twice. With no usable saved balance the whole balance is 0, as in
  // PortfolioSnapshot, never a shared figure.
  const wholeBalance = (id: string): number => {
    const value = Number(saved.get(id)?.balance);
    return Number.isFinite(value) ? value : 0;
  };
  const currentBalances =
    to === currentMonth ? new Map(accounts.map((a) => [a.id, wholeBalance(a.id)])) : undefined;
  const sourceAt = new Map<string, string>();
  const firstAt = new Map<string, { idx: number; source: string }>();
  for (const r of rows) {
    const idx = monthIndex(r.year, r.month);
    const source = safeSnapshotSource(r.source);
    sourceAt.set(`${r.accountId}|${idx}`, source);
    if (idx < (firstAt.get(r.accountId)?.idx ?? Number.POSITIVE_INFINITY)) {
      firstAt.set(r.accountId, { idx, source });
    }
  }
  const series = selectNetWorthSeries(
    accounts.map((a) => ({
      id: a.id,
      type: a.rawType,
      name: a.name,
      closedOn: saved.get(a.id)?.closedOn,
      heldBefore: saved.get(a.id)?.heldBefore,
      ownership: saved.get(a.id)?.ownership,
      sharePercent: saved.get(a.id)?.sharePercent,
    })),
    rows,
    basis,
    { through: monthLabel(to), currentBalances },
  );
  const grid = new Map<number, Map<string, Cell>>();
  const lastSource = new Map<string, string>();
  for (const p of series) {
    const idx = parseMonth(p.month) as number;
    const cells = new Map<string, Cell>();
    for (const v of p.accounts) {
      const recorded = sourceAt.get(`${v.accountId}|${idx}`);
      if (recorded !== undefined) {
        lastSource.set(v.accountId, recorded);
      }
      cells.set(v.accountId, {
        value: v.value,
        carried: v.carried,
        source: lastSource.get(v.accountId) ?? firstAt.get(v.accountId)?.source ?? "manual",
      });
    }
    grid.set(idx, cells);
  }
  return grid;
}

interface Group {
  key: string;
  label: string;
  category?: (typeof ACCOUNT_CATEGORIES)[number];
  isLiability: boolean;
  members: Array<ResolvedAccount>;
  /** Net worth (assets minus liabilities) rather than a plain sum. */
  net: boolean;
}

/** Amounts owed: liabilities and student loans (shown only when the user counts them). */
const owes = (a: ResolvedAccount): boolean => a.isLiability || a.category === "studentLoans";

/** The group's balance at one month, or null when none of its accounts has a value yet. */
function groupAt(grid: Map<number, Map<string, Cell>>, g: Group, idx: number) {
  const cells = grid.get(idx);
  if (!cells) {
    return null;
  }
  let total = 0;
  let any = false;
  let carried = 0;
  const sources = new Set<string>();
  const ids = new Set<string>();
  for (const a of g.members) {
    const c = cells.get(a.id);
    if (!c) {
      continue;
    }
    ids.add(a.id);
    any = true;
    if (c.carried && c.value !== 0) {
      carried += 1;
    }
    sources.add(c.source);
    total += g.net && owes(a) ? -c.value : c.value;
  }
  if (!any) {
    return null;
  }
  return {
    value: round2(total),
    ids,
    carried,
    source: sources.size === 1 ? ([...sources][0] as string) : "mixed",
  };
}

export const getBalanceHistory = defineFlumpTool({
  name: "get_balance_history",
  title: "Balance history",
  description:
    "Month-end balances recorded in Flump between two months, per account, per category or as a net-worth total, at monthly, calendar-quarter or calendar-year intervals (a period cut short by the range is flagged partial). metric balance gives the value at the end of each period; delta gives the change from the end of the previous period (current minus previous, up or down); pctDelta gives that change as a percentage. Debts and mortgages are the amount owed as a positive number. A month with no recorded value carries the last known value forward and is flagged carriedForward, unless that value is zero; accountsCarried and accountsTotal say how many of the accounts behind a figure are carried forward; source says how each value was recorded. Net worth follows the user's choices of what counts (netWorthLeavesOut): student loans appear only when the user counts them, and property and mortgages are left out of the total when the user does not count them. Results are paged: ask for the next page while page is below totalPages.",
  input: {
    from: MONTH.describe("First month, in the form 2025-04"),
    to: MONTH.describe("Last month, in the form 2025-04"),
    accountIds: z
      .array(z.string().max(40))
      .max(50)
      .optional()
      .describe("Only these accounts (short ids from list_accounts)"),
    category: z.enum(ACCOUNT_CATEGORIES).optional().describe("Only accounts in this category"),
    groupBy: z
      .enum(["account", "category", "total"])
      .default("total")
      .describe("One series per account, per category, or one net-worth total (default)"),
    metric: z.enum(["balance", "delta", "pctDelta"]).default("balance"),
    interval: z.enum(["month", "quarter", "year"]).default("month"),
    page: z.number().int().min(1).max(1000).default(1).describe("Result page, from 1"),
  },
  result,
  maxTokens: 6000,
  async handler(input, ctx, { responseFormat }) {
    const from = parseMonth(input.from) as number;
    const to = parseMonth(input.to) as number;
    if (from > to) {
      throw new FlumpToolError("INVALID_ARGUMENT", "from must not be after to.", {
        field: "from",
        hint: "Swap the months or pick a later to.",
      });
    }
    // Counted arithmetically first, so a huge range is rejected without building it.
    const count = periodCount(from, to, input.interval);
    if (count > MAX_PERIODS) {
      throw new FlumpToolError(
        "INVALID_ARGUMENT",
        `That range has ${count} periods; the most is ${MAX_PERIODS}.`,
        { field: "interval", hint: "Use a quarter or year interval, or a shorter range." },
      );
    }
    const grid = periods(from, to, input.interval);

    const [openAccounts, closedAccounts, basis] = await Promise.all([
      ctx.dataProvider.getAccounts(ctx.token.userId),
      ctx.dataProvider.getClosedAccounts(ctx.token.userId),
      ctx.dataProvider.getNetWorthBasis(ctx.token.userId),
    ]);
    // Closed accounts come last, so the labels of the open ones match list_accounts.
    const rawAccounts = [...openAccounts, ...closedAccounts];
    const snapshot = new PortfolioSnapshot(rawAccounts, []);
    const index = indexAccounts(ctx, snapshot.getResolvedAccounts());
    const saved = new Map(rawAccounts.map((a, i) => [String(a.id || `acc_${i}`), a]));
    // Per account and per category, property, mortgages and pensions are always available; the
    // net-worth total follows the user's basis. Student loans follow the basis everywhere.
    const listBasis: NetWorthBasis = {
      countProperty: true,
      countStudentLoan: basis.countStudentLoan,
      countPension: true,
    };
    const { leftOut } = resolveSnapshotNetWorthScope(snapshot, basis);
    // A child's savings are listed on their own, as the accounts are, and never in the total.
    let selected = index.accounts.filter(
      (a) => a.category === "childSavings" || countsTowardNetWorth(a.category, listBasis),
    );
    if (input.accountIds) {
      const wanted = new Set<string>();
      for (const id of input.accountIds) {
        const account = index.resolve(id);
        if (!account) {
          throw new FlumpToolError("NOT_FOUND", "An account id was not recognised.", {
            field: "accountIds",
            hint: "Use the short ids returned by list_accounts.",
          });
        }
        wanted.add(account.id);
      }
      selected = selected.filter((a) => wanted.has(a.id));
    }
    // An account closed before the range is in no month of it, so it names no series there.
    selected = selected.filter((a) => {
      const closed = closedMonthOf(saved.get(a.id) ?? {});
      return closed === null || (parseMonth(closed) ?? from) >= from;
    });
    if (input.category) {
      selected = selected.filter((a) => a.category === input.category);
    }

    const rows =
      selected.length === 0
        ? []
        : await ctx.dataProvider.getAccountSnapshots(ctx.token.userId, {
            from: input.from,
            to: input.to,
            accountIds: selected.map((a) => a.id),
          });
    const cells = buildGrid(selected, saved, rows, to, listBasis);
    // The first row after the range (an account held before it was added) records nothing in it.
    const recorded = new Set(
      rows.flatMap((r) => (monthIndex(r.year, r.month) <= to ? [r.accountId] : [])),
    );
    const withRecorded = selected.filter((a) => recorded.has(a.id));
    // An account with no recorded month still joins the current month at its saved balance
    // (buildGrid), so it is a member of the series there, as on the web history page.
    const inGrid = new Set([...cells].flatMap(([idx, m]) => (idx <= to ? [...m.keys()] : [])));
    const withData = selected.filter((a) => recorded.has(a.id) || inGrid.has(a.id));

    let groups: Array<Group>;
    if (input.groupBy === "account") {
      groups = withData.map((a) => ({
        key: index.idOf("acc", a.id),
        label: index.labelOf(a),
        category: a.category,
        isLiability: owes(a),
        members: [a],
        net: false,
      }));
    } else if (input.groupBy === "category") {
      groups = ACCOUNT_CATEGORIES.flatMap((category) => {
        const members = withData.filter((a) => a.category === category);
        if (members.length === 0) {
          return [];
        }
        return [
          {
            key: category,
            label: category,
            category,
            // One category is all assets or all liabilities, so its series is a plain sum.
            isLiability: members[0] ? owes(members[0]) : false,
            members,
            net: false,
          },
        ];
      });
    } else {
      const counted = withData.filter((a) => countsTowardNetWorth(a.category, basis));
      groups =
        counted.length === 0
          ? []
          : [
              {
                key: "total",
                label: "Net worth",
                isLiability: false,
                members: counted,
                net: true,
              },
            ];
    }

    const budget = MAX_POINTS_PER_PAGE[responseFormat];
    const perPage = Math.max(1, Math.floor(budget / grid.length));
    const totalPages = Math.ceil(groups.length / perPage);
    if (input.page > Math.max(1, totalPages)) {
      throw new FlumpToolError(
        "INVALID_ARGUMENT",
        `Page ${input.page} does not exist. Pages available: ${totalPages}.`,
        {
          field: "page",
          hint: "Ask for page 1.",
        },
      );
    }
    const pageGroups = groups.slice((input.page - 1) * perPage, input.page * perPage);

    const series = pageGroups.map((g) => {
      const points: Array<z.infer<typeof point>> = [];
      for (const p of grid) {
        const end = groupAt(cells, g, p.end);
        if (!end) {
          continue;
        }
        if (input.metric === "balance") {
          points.push({
            period: p.label,
            value: end.value,
            carriedForward: end.carried > 0,
            accountsCarried: end.carried,
            accountsTotal: end.ids.size,
            source: end.source,
            ...(p.partial && { partial: true as const }),
          });
          continue;
        }
        const prev = groupAt(cells, g, p.start - 1);
        const delta = prev ? round2(end.value - prev.value) : null;
        const value =
          input.metric === "delta"
            ? delta
            : delta === null || !prev || prev.value === 0
              ? null
              : round2((delta / Math.abs(prev.value)) * 100);
        const added = prev ? [...end.ids].filter((id) => !prev.ids.has(id)).length : 0;
        points.push({
          period: p.label,
          value,
          carriedForward: end.carried > 0,
          accountsCarried: end.carried,
          accountsTotal: end.ids.size,
          source: end.source,
          ...(responseFormat === "detailed" && { balance: end.value }),
          ...(p.partial && { partial: true as const }),
          ...(added > 0 && { accountsAdded: added }),
        });
      }
      return {
        key: g.key,
        label: g.label,
        ...(g.category && { category: g.category }),
        isLiability: g.isLiability,
        points,
      };
    });

    const missing: Array<Missing> = [];
    if (selected.length > 0 && withRecorded.length === 0) {
      missing.push({
        field: "accountHistory",
        why: "No month-end balance is recorded on or before the requested months for the selected accounts.",
        askUser:
          "Would you like to record month-end balances for your accounts so a history can be shown?",
      });
    } else if (withData.length < selected.length) {
      missing.push({
        field: "accountHistory.accounts",
        why: `Selected accounts with no month-end balance on or before ${input.to} are left out: ${selected.length - withData.length} of ${selected.length}.`,
        askUser: "Would you like to record month-end balances for the accounts with no history?",
      });
    }

    const notes = [
      "Values are month-end balances recorded in Flump; a month with no recorded value repeats the last known value (carriedForward true unless that value is zero). accountsCarried of accountsTotal says how much of a figure is carried forward.",
      "A quarter or year shows the balance at its last month within the range; a delta compares it with the month before the period starts.",
      "An account's first recorded month adds its whole balance, so a delta there is partly a new account rather than a change; accountsAdded counts such accounts. An account the user already had when they added it counts its first recorded balance in earlier months too, as carriedForward.",
      "Quarters and years are calendar periods, not UK tax years.",
      ...(input.groupBy === "total"
        ? [
            "The total is what is owned minus what is owed, for the selected accounts that net worth counts.",
          ]
        : []),
      ...(index.accounts.some((a) => a.category === "studentLoans") && !basis.countStudentLoan
        ? [
            "Student loans are not counted in net worth under the user's choices, so they do not appear here, even when asked for by id or category.",
          ]
        : []),
      ...(input.groupBy === "total" &&
      !basis.countProperty &&
      (leftOut.includes("property") || leftOut.includes("mortgage"))
        ? [
            "Property values and mortgage balances are not counted in net worth under the user's choices, so the total leaves them out. Ask per account or per category to see them.",
          ]
        : []),
      ...(input.groupBy === "total" && leftOut.includes("childSavings")
        ? [CHILD_SAVINGS_NOTE]
        : []),
      ...(input.groupBy === "total" && leftOut.includes("pension")
        ? [
            "Pensions are not counted in net worth under the user's choices, so the total leaves them out. Ask per account or per category to see them.",
          ]
        : []),
    ];

    return {
      result: {
        from: input.from,
        to: input.to,
        groupBy: input.groupBy,
        metric: input.metric,
        interval: input.interval,
        series,
        netWorthLeavesOut: leftOut,
        seriesCount: groups.length,
        page: input.page,
        totalPages,
        notes,
      },
      provenance: { series: "account_history" },
      missing,
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getBalanceHistoryResult };

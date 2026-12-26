import {
  withClosedAccounts,
  DEFAULT_NET_WORTH_BASIS,
  loadFinancialPicture,
  profileFactsFromProfile,
  profileFromFacts,
} from "@flump/finance-engine";
import type { BuildContextPackInput, PictureRowSource, TaxRecord } from "@flump/finance-engine";
import type {
  AccountCoverage,
  AccountSnapshotRow,
  McpBalance,
  McpBudgetEntry,
  McpBusiness,
  McpCheckIn,
  McpFinancialData,
  McpInvoice,
  McpEditableDetails,
  McpPayHoursEntry,
  McpSavingsGoal,
  McpTaxRecord,
  McpUserDataProvider,
  McpWorkLogEntry,
  McpPayHistoryEntry,
  McpYearPlanChoices,
  MonthRange,
} from "../types.js";
import {
  MAX_BALANCE_ROWS,
  MAX_BUDGET_ENTRY_ROWS,
  MAX_BUSINESS_PAYMENT_ROWS,
  MAX_CHECK_IN_ROWS,
  MAX_INVOICE_ROWS,
  MAX_PAY_HOURS_ROWS,
  MAX_SAVINGS_GOAL_ROWS,
  MAX_WORK_LOG_ROWS,
} from "../types.js";

/** Month index (year * 12 + month - 1); "YYYY-MM" strings compare the same way. */
export const monthIndex = (year: number, month: number): number => year * 12 + (month - 1);

export function monthLabel(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Parses "YYYY-MM" to a month index, or null. */
export function parseMonth(value: string): number | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  return m ? monthIndex(Number(m[1]), Number(m[2])) : null;
}

type Queries = Omit<McpUserDataProvider, "getUserFinancialData">;

/** The change time the in-memory budget entries report when a fixture gives none. */
const FIXTURE_UPDATED_AT = "2026-01-01T00:00:00.000Z";

/**
 * One user's loaded data for the in-memory queries. The context pack carries no work log, so
 * `workLogEntries` is set only by tests and fixtures; the stdio transport lists none.
 */
export type InMemoryDataSet = BuildContextPackInput & {
  workLogEntries?: ReadonlyArray<McpWorkLogEntry>;
  invoices?: ReadonlyArray<McpInvoice>;
  invoicingSettingsUpdatedAt?: string | null;
  savingsGoals?: ReadonlyArray<McpSavingsGoal>;
  /** The hours log for hourly pay, and the average the profile holds. */
  payHours?: ReadonlyArray<McpPayHoursEntry>;
  loggedHoursAWeek?: number | null;
  business?: Omit<McpBusiness, "paymentTotal">;
  /** Monthly check-ins (month, when finished); the accounts counted are worked out here. */
  checkIns?: ReadonlyArray<Pick<McpCheckIn, "month" | "completedAt">>;
  checkInDay?: number | null;
  yearPlanChoices?: McpYearPlanChoices;
  payHistory?: ReadonlyArray<McpPayHistoryEntry>;
  /** What get_profile_and_plan reads; without it, no profile row and the default plan. */
  editableDetails?: McpEditableDetails;
};

/** The default retirement plan, as the backend reads it for a user who has not saved one. */
const DEFAULT_PLAN_DETAILS: McpEditableDetails["retirementPlan"] = {
  retirementAge: null,
  planToAge: null,
  targetYearlyGbp: null,
  targetFromBudget: false,
  targetBudgetLines: null,
  excludedAccountIds: [],
  statePensionAge: null,
  statePensionAnnualForecastGbp: null,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
  inflationRate: 0.02,
  updatedAt: null,
};

/**
 * A picture row source over an already-loaded data set (one user's), for the stdio transport
 * and tests. The input holds saved facts rather than a profile row, so the profile is rebuilt
 * from them in a shape that maps back to the same facts, net worth and Breathing room choices.
 */
export function inMemoryPictureSource(data: BuildContextPackInput): PictureRowSource {
  return {
    profile: async () =>
      profileFromFacts(data.profileFacts, data.netWorthBasis, data.breathingRoomChoices),
    // The loader splits the closed ones off again, as it does for the saved rows.
    accounts: async () => withClosedAccounts(data),
    accountDetails: async () => [...(data.accountDetails ?? [])],
    budgetEntries: async () => [...(data.budgetEntries ?? [])],
    // The picture reads only the tax fields the pack input carries; receipts are never present.
    taxRecords: async () => [...(data.taxRecords ?? [])] as Array<TaxRecord>,
  };
}

/** The data set with its financial picture, built by the engine's one assembler. */
export async function withFinancialPicture(
  data: BuildContextPackInput,
  asOf: Date = new Date(),
): Promise<McpFinancialData> {
  const { picture } = await loadFinancialPicture(inMemoryPictureSource(data), {
    asOf,
  });
  return { ...data, picture };
}

function rowsOf(data: BuildContextPackInput): Array<AccountSnapshotRow> {
  const owned = new Set(
    [...(data.accounts ?? []), ...(data.closedAccounts ?? [])].map((a) => String(a.id)),
  );
  const out: Array<AccountSnapshotRow> = [];
  for (const d of data.accountDetails ?? []) {
    const accountId = String(d.accountId ?? d.account_id ?? "");
    const year = Number(d.year);
    const month = Number(d.month);
    const value = Number(d.value);
    if (!owned.has(accountId) || !Number.isInteger(year) || !Number.isInteger(month)) {
      continue;
    }
    if (month < 1 || month > 12 || !Number.isFinite(value)) {
      continue;
    }
    out.push({
      accountId,
      year,
      month,
      value,
      source: String(d.source ?? "manual"),
    });
  }
  return out.sort(
    (a, b) =>
      a.accountId.localeCompare(b.accountId) ||
      monthIndex(a.year, a.month) - monthIndex(b.year, b.month),
  );
}

// Compare the date part only, so a timestamp form ("2026-03-31T00:00:00Z") still matches.
const day = (d: string | null | undefined) => (d ? String(d).slice(0, 10) : null);

/**
 * The ranged provider methods over an already-loaded data set. Used by the stdio transport (which
 * only has the context pack) and by tests. The backend implements them in SQL instead.
 */
export function inMemoryQueries(load: (userId: string) => Promise<InMemoryDataSet>): Queries {
  return {
    async getAccounts(userId) {
      return (await load(userId)).accounts ?? [];
    },
    async getClosedAccounts(userId) {
      return (await load(userId)).closedAccounts ?? [];
    },
    async getProfileFacts(userId) {
      return (await load(userId)).profileFacts ?? profileFactsFromProfile(null);
    },
    async getNetWorthBasis(userId) {
      return (await load(userId)).netWorthBasis ?? { ...DEFAULT_NET_WORTH_BASIS };
    },
    async getAccountSnapshots(userId, range) {
      const from = parseMonth(range.from);
      const to = parseMonth(range.to);
      if (from === null || to === null) {
        return [];
      }
      const wanted = range.accountIds ? new Set(range.accountIds) : null;
      const data = await load(userId);
      const rows = rowsOf(data).filter((r) => !wanted || wanted.has(r.accountId));
      const held = new Set(
        [...(data.accounts ?? []), ...(data.closedAccounts ?? [])].flatMap((a) =>
          a.heldBefore === true ? [String(a.id)] : [],
        ),
      );
      const seeds = new Map<string, AccountSnapshotRow>();
      const inRange: Array<AccountSnapshotRow> = [];
      // The first row after the range of an account held before it was added, when it has none by
      // `to`: the months before that row count its value.
      const firsts = new Map<string, AccountSnapshotRow>();
      const known = new Set<string>();
      for (const r of rows) {
        const idx = monthIndex(r.year, r.month);
        if (idx < from) {
          seeds.set(r.accountId, r);
        } else if (idx <= to) {
          inRange.push(r);
        } else if (held.has(r.accountId) && !known.has(r.accountId)) {
          firsts.set(r.accountId, r);
        }
        known.add(r.accountId);
      }
      return [...seeds.values(), ...inRange, ...firsts.values()];
    },
    async getDataCoverage(userId) {
      const byAccount = new Map<string, Array<AccountSnapshotRow>>();
      for (const r of rowsOf(await load(userId))) {
        const list = byAccount.get(r.accountId) ?? [];
        list.push(r);
        byAccount.set(r.accountId, list);
      }
      const out: Array<AccountCoverage> = [];
      for (const [accountId, list] of byAccount) {
        const months = [...new Set(list.map((r) => monthIndex(r.year, r.month)))].sort(
          (a, b) => a - b,
        );
        const gaps: Array<MonthRange> = [];
        let prev: number | undefined;
        for (const cur of months) {
          if (prev !== undefined && cur - prev > 1) {
            gaps.push({ from: monthLabel(prev + 1), to: monthLabel(cur - 1) });
          }
          prev = cur;
        }
        out.push({
          accountId,
          firstMonth: monthLabel(months[0] as number),
          lastMonth: monthLabel(months.at(-1) as number),
          recordedMonths: months.length,
          gaps,
          sources: [...new Set(list.map((r) => r.source))].sort(),
        });
      }
      return out;
    },
    async getTaxRecords(userId, { fromDate, toDate }) {
      const records = ((await load(userId)).taxRecords ?? []) as unknown as Array<McpTaxRecord>;
      return records.filter((r) => {
        const date = day(r.date) as string;
        if (date > toDate) {
          return false;
        }
        if (r.frequency === "monthly") {
          const end = day(r.endDate);
          return !end || end >= fromDate;
        }
        return date >= fromDate;
      });
    },
    async getWorkLogEntries(userId, { fromDate, toDate, billed, limit }) {
      const matches = ((await load(userId)).workLogEntries ?? [])
        .filter((e) => {
          const date = String(e.date).slice(0, 10);
          return (
            date >= fromDate && date <= toDate && (billed === undefined || e.billed === billed)
          );
        })
        .map((e) => ({ ...e }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      return {
        entries: matches.slice(0, Math.min(limit, MAX_WORK_LOG_ROWS)),
        total: matches.length,
      };
    },
    async getBudgetEntries(userId, { limit }) {
      const all: Array<McpBudgetEntry> = ((await load(userId)).budgetEntries ?? []).map((e) => ({
        id: e.id,
        category: e.category,
        name: e.name,
        amount: Number(e.amount),
        frequency: e.frequency,
        isIncome: e.isIncome,
        isEssential: e.isEssential,
        ownership: e.ownership === "joint" ? "joint" : "sole",
        sharePercent: e.sharePercent ?? null,
        linkKind: e.linkKind ?? null,
        linkAccountId: e.linkAccountId ?? null,
        startMonth: e.startMonth ?? null,
        endMonth: e.endMonth ?? null,
        amountChanges: [...(e.amountChanges ?? [])],
        dueMonths: [...(e.dueMonths ?? [])],
        oneOff: e.oneOff === true,
        paymentDay: e.paymentDay ?? null,
        // The context pack's entries carry no change time: a fixture's own, else a fixed one.
        updatedAt:
          "updatedAt" in e && typeof e.updatedAt === "string" ? e.updatedAt : FIXTURE_UPDATED_AT,
      }));
      return { entries: all.slice(0, Math.min(limit, MAX_BUDGET_ENTRY_ROWS)), total: all.length };
    },
    async getInvoices(userId, { status, limit }) {
      const data = await load(userId);
      const matches = (data.invoices ?? [])
        .filter((i) => status === undefined || i.status === status)
        .map((i) => ({ ...i, workLogEntryIds: [...i.workLogEntryIds] }))
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.id.localeCompare(a.id));
      return {
        invoices: matches.slice(0, Math.min(limit, MAX_INVOICE_ROWS)),
        total: matches.length,
        settingsUpdatedAt: data.invoicingSettingsUpdatedAt ?? null,
      };
    },
    async getBalances(userId, { from, to, accountIds, limit }) {
      const lo = parseMonth(from);
      const hi = parseMonth(to);
      if (lo === null || hi === null || lo > hi) {
        return { balances: [], total: 0 };
      }
      const wanted = accountIds ? new Set(accountIds) : null;
      const matches: Array<McpBalance> = ((await load(userId)).accountDetails ?? [])
        .flatMap((d) => {
          const accountId = String(d.accountId ?? d.account_id ?? "");
          const index = monthIndex(Number(d.year), Number(d.month));
          if (index < lo || index > hi || (wanted && !wanted.has(accountId))) {
            return [];
          }
          return [
            {
              id: String(d.id ?? ""),
              accountId,
              year: Number(d.year),
              month: Number(d.month),
              value: Number(d.value),
              source: typeof d.source === "string" ? d.source : "manual",
              updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : FIXTURE_UPDATED_AT,
            },
          ];
        })
        .sort(
          (a, b) =>
            monthIndex(a.year, a.month) - monthIndex(b.year, b.month) ||
            a.accountId.localeCompare(b.accountId),
        );
      return {
        balances: matches.slice(0, Math.min(limit, MAX_BALANCE_ROWS)),
        total: matches.length,
      };
    },
    async getSavingsGoals(userId) {
      return ((await load(userId)).savingsGoals ?? [])
        .slice(0, MAX_SAVINGS_GOAL_ROWS)
        .map((g) => ({ ...g }));
    },
    async getBusiness(userId, { fromDate = "", toDate = "9999-12-31", limit }) {
      const { business } = await load(userId);
      if (!business) {
        return null;
      }
      const payments = business.payments.filter((p) => p.paidOn >= fromDate && p.paidOn <= toDate);
      return {
        ...business,
        payments: payments.slice(0, Math.min(limit, MAX_BUSINESS_PAYMENT_ROWS)),
        paymentTotal: payments.length,
      };
    },
    async getPayHours(userId, { fromDate, toDate, limit }) {
      const data = await load(userId);
      const matches = (data.payHours ?? [])
        .filter((e) => e.periodStart <= toDate && e.periodEnd >= fromDate)
        .map((e) => ({ ...e }))
        .sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.id.localeCompare(b.id));
      return {
        entries: matches.slice(0, Math.min(limit, MAX_PAY_HOURS_ROWS)),
        total: matches.length,
        loggedHoursAWeek: data.loggedHoursAWeek ?? null,
      };
    },
    async getPayHistory(userId) {
      return (await load(userId)).payHistory ?? [];
    },
    async getCheckIns(userId, { limit }) {
      const data = await load(userId);
      const details = data.accountDetails ?? [];
      return [...(data.checkIns ?? [])]
        .sort((a, b) => b.month.localeCompare(a.month))
        .slice(0, Math.min(limit, MAX_CHECK_IN_ROWS))
        .map((c) => {
          const index = parseMonth(c.month);
          const accounts = new Set(
            details
              .filter((d) => monthIndex(Number(d.year), Number(d.month)) === index)
              .map((d) => String(d.accountId ?? d.account_id ?? "")),
          );
          return { month: c.month, completedAt: c.completedAt, accountsWithBalance: accounts.size };
        });
    },
    async getYearPlanChoices(userId) {
      return (await load(userId)).yearPlanChoices ?? { startMonth: null, moneyInOut: false };
    },
    async getCheckInDay(userId) {
      return (await load(userId)).checkInDay ?? null;
    },
    async getEditableDetails(userId) {
      const details = (await load(userId)).editableDetails;
      return structuredClone(
        details ?? { profile: null, retirementPlan: { ...DEFAULT_PLAN_DETAILS } },
      );
    },
  };
}

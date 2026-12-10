// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ACCOUNT_SUBTYPE_LABEL,
  selectRecordedMonthComparison,
  selectSeriesChange,
} from "@flump/finance-engine";
import type { NetWorthLeftOut, RecordedMonthComparison } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  sourceLabel as accountSourceNote,
  BALANCE_HISTORY_COPY,
  HISTORY_DESCRIPTION,
} from "~/components/accounts/AccountDetails/AccountDetails";
import {
  ACCOUNT_CHART_NOT_ENOUGH,
  accountChartSummary,
  accountSourceLabel,
} from "~/components/charts/AccountDetailChart/AccountDetailChart";
import type { AccountChartRow } from "~/components/charts/AccountDetailChart/AccountDetailChart";
import {
  ACCOUNT_DETAIL_COPY,
  balanceDateLine,
  NOT_COUNTED_TEXT,
  ownerPageFor,
  typeSubtitle,
} from "~/containers/accounts/accountDetailContainer/AccountDetailContainer";
import { ACCOUNTS_EMPTY } from "~/containers/accounts/accountsContainer/AccountsContainer";
import {
  ACCOUNTS_LIST_COPY,
  HISTORY_HREF,
  STUDENT_LOAN_FACTS,
  studentLoanFootnote,
  TYPE_LABEL,
  typeLine,
} from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { changeByAccountCaption } from "~/features/snapshot/components/MonthlyChangeTable/MonthlyChangeTable";
import { sourceLabel as historySourceNote } from "~/features/snapshot/components/NetWorthHistoryChart/NetWorthHistoryChart";
import {
  basisSentence,
  chartSummary,
  comparedMonthsText,
  fewMonthsPrompt,
  HISTORY_COPY,
  notRecordedPrompt,
  recordedForSentence,
  sentences,
} from "~/features/snapshot/components/SnapshotHistoryPage/SnapshotHistoryPage";
import { formatSignedChange, spokenChange } from "~/features/snapshot/snapshotCopy";
import {
  changeSinceSentence,
  formatMonth,
  historySourceLabel,
  nextCheckInDate,
} from "~/features/snapshot/snapshotModel";
import { stringRecord } from "~/test/parse-body";

/**
 * The mobile app's accounts list, account page and net worth history say what web's say (E12 S6,
 * plan 9.9). The app keeps its words in `apps/mobile/src/copy/accounts.ts`; this test, run by
 * web's suite so a web-only change fails at once, pins them to web's own constants and functions.
 * The mobile files sit outside this project, so they are loaded by path (as `homeCopyParity`).
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);
/** Web's i18n strings, where the add button's words live. */
const COMMON = stringRecord(
  JSON.parse(
    readFileSync(new URL("../../../public/locales/en/common.json", import.meta.url), "utf8"),
  ),
);

type Fn<A extends Array<unknown>, R> = (...args: A) => R;
interface MobileAccounts {
  historySummary(months: number): string;
  ACCOUNTS: Record<string, string>;
  ACCOUNT: Record<string, string>;
  HISTORY: Record<string, string>;
  SHOW_DATA: { show: string; hide: string };
  STUDENT_LOAN_FACTS: string;
  studentLoanFootnote: Fn<[boolean], string>;
  typeLine: Fn<
    [
      {
        name: string;
        type: string;
        accountSubtype?: string | null;
        ownership?: string;
        sharePercent?: number;
      },
    ],
    string | null
  >;
  balanceDateLine: Fn<
    [
      { month: number; year: number },
      { month: number; year: number; source?: string | null } | null,
    ],
    string | null
  >;
  heroSentences: Fn<Array<string | null>, string | null>;
  accountTypeSubtitle: Fn<
    [{ name: string; type: string; accountSubtype?: string | null }],
    string | null
  >;
  accountMonthNote: Fn<[{ source?: string | null; carried?: true }], string>;
  accountChartSummary: Fn<[string | null, number | null, boolean], string>;
  accountChartTitle: Fn<[string], string>;
  fewMonthsPrompt: Fn<[number], string>;
  comparedMonthsText: Fn<[RecordedMonthComparison], string>;
  notRecordedPrompt: Fn<[string], string>;
  basisSentence: Fn<[ReadonlyArray<NetWorthLeftOut>], string>;
  sentences: Fn<Array<string>, string>;
  historyChartSummary: Fn<[string | null, number | null, boolean, boolean], string>;
  recordedForSentence: Fn<[string, number], string>;
  formatMonth: Fn<[string], string>;
  nextCheckInLine: Fn<[string], string>;
  changeByAccountCaption: Fn<[string, string], string>;
  formatSignedChange: Fn<[number], string>;
  spokenChange: Fn<[number], string>;
  historySourceLabel: Fn<[string | null | undefined], string | undefined>;
  pounds: Fn<[number], string>;
  ownerPageFor: Fn<[string], "mortgage" | "debts" | null>;
}
interface MobileShell {
  NET_WORTH_HISTORY_WEB_ROUTE: string;
}
interface MobileNavItems {
  findMorePage: (key: string) => { webRoute: string } | undefined;
}

const load = async <T,>(path: string) =>
  (await import(/* @vite-ignore */ fileURLToPath(new URL(path, MOBILE_SRC)))) as T;
const mobile = () => load<MobileAccounts>("copy/accounts.ts");

/** Web's chart summaries format whole pounds, as `useFormatCurrency` with no pence. */
const whole = (v: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(v);

describe("the mobile accounts list says what web's says", () => {
  it("the hero, groups, totals and empty state", async () => {
    const { ACCOUNTS } = await mobile();
    for (const [key, words] of Object.entries(ACCOUNTS_LIST_COPY)) {
      expect([key, ACCOUNTS[key]]).toEqual([key, words]);
    }
    expect(ACCOUNTS.emptyTitle).toBe(ACCOUNTS_EMPTY.title);
    expect(ACCOUNTS.emptyDescription).toBe(ACCOUNTS_EMPTY.description);
    expect(ACCOUNTS.startCheckIn).toBe(HISTORY_COPY.startCheckIn);
    // Web's `t("addAccount")` (E12 S8: the app opens its own add form).
    expect(ACCOUNTS.addAccount).toBe(COMMON.addAccount);
  });

  it("the student loan words and the type labels", async () => {
    const m = await mobile();
    expect(m.STUDENT_LOAN_FACTS).toBe(STUDENT_LOAN_FACTS);
    expect(m.studentLoanFootnote(true)).toBe(studentLoanFootnote(true));
    expect(m.studentLoanFootnote(false)).toBe(studentLoanFootnote(false));
  });

  it("every type and subtype label, through the type line", async () => {
    const m = await mobile();
    const row = { id: "x", name: "x", balance: 1, changePercent: null, favourable: true };
    for (const type of Object.keys(TYPE_LABEL)) {
      expect([type, m.typeLine({ name: "x", type })]).toEqual([type, typeLine({ ...row, type })]);
    }
    for (const accountSubtype of Object.keys(ACCOUNT_SUBTYPE_LABEL)) {
      expect([accountSubtype, m.typeLine({ name: "x", type: "Saving", accountSubtype })]).toEqual([
        accountSubtype,
        typeLine({ ...row, type: "Saving", accountSubtype }),
      ]);
    }
  });

  it.each([
    { name: "Current account", type: "Current" },
    { name: "Easy access savings", type: "Saving" },
    { name: "Mortgage", type: "Mortgage", ownership: "joint" as const, sharePercent: 50 },
    { name: "Our home", type: "Property", ownership: "joint" as const, sharePercent: 40 },
    { name: "Mortgage", type: "Mortgage", ownership: "joint" as const, sharePercent: 0 },
    { name: "Mortgage", type: "Mortgage", ownership: "joint" as const, sharePercent: 33.333 },
    { name: "ISA", type: "Investment", accountSubtype: "stocks_and_shares_isa" },
    { name: "Bonds", type: "Bonds from a later backend" },
  ])("the type line for $name ($type)", async (row) => {
    const m = await mobile();
    const web = typeLine({ id: "x", balance: 1, changePercent: null, favourable: true, ...row });
    expect(m.typeLine(row)).toBe(web);
  });

  it("the ISA subtype reads in sentence case on both", async () => {
    const m = await mobile();
    const row = { name: "x", type: "Investment", accountSubtype: "stocks_and_shares_isa" };
    expect(ACCOUNT_SUBTYPE_LABEL.stocks_and_shares_isa).toBe("Stocks and shares ISA");
    expect(m.typeLine(row)).toBe("Stocks and shares ISA");
  });

  it("the history route is web's", async () => {
    const shell = await load<MobileShell>("navigation/shell.ts");
    expect(shell.NET_WORTH_HISTORY_WEB_ROUTE).toBe(HISTORY_HREF);
  });
});

describe("the mobile account page says what web's says", () => {
  it("the labels, not counted, not found and the history section", async () => {
    const { ACCOUNT } = await mobile();
    for (const [key, words] of Object.entries(ACCOUNT_DETAIL_COPY)) {
      expect([key, ACCOUNT[key]]).toEqual([key, words]);
    }
    expect(ACCOUNT.notCounted).toBe(NOT_COUNTED_TEXT);
    expect(ACCOUNT.historyTitle).toBe(BALANCE_HISTORY_COPY.title);
    expect(ACCOUNT.noHistoryTitle).toBe(BALANCE_HISTORY_COPY.emptyTitle);
    expect(ACCOUNT.noHistoryDescription).toBe(BALANCE_HISTORY_COPY.emptyDescription);
    expect(ACCOUNT.historyDescription).toBe(HISTORY_DESCRIPTION);
    // The closed history's line (collapsible sections spec), both ways round "month".
    const { historySummary } = await mobile();
    const details = readFileSync(
      new URL("../../components/accounts/AccountDetails/AccountDetails.tsx", import.meta.url),
      "utf8",
    );
    expect(details).toContain('`${months} ${months === 1 ? "month" : "months"} recorded`');
    expect(details).toContain('persistKey="account.balance-history"');
    expect(historySummary(1)).toBe("1 month recorded");
    expect(historySummary(4)).toBe("4 months recorded");
    expect(ACCOUNT.chartNotEnough).toBe(ACCOUNT_CHART_NOT_ENOUGH);
  });

  it.each(Object.keys(TYPE_LABEL).concat("Bonds from a later backend"))(
    "the owner page link for %s: web's words, and the app's own page for web's route (S11)",
    async (type) => {
      const m = await mobile();
      const { findMorePage } = await load<MobileNavItems>("navigation/navItems.ts");
      const { ACCOUNT } = m;
      const web = ownerPageFor(type);
      const page = m.ownerPageFor(type);
      if (!web) {
        expect(page).toBeNull();
        return;
      }
      // The app opens its own Mortgage or Cards and loans page, the page web's route names.
      const mobileLink =
        page === "mortgage"
          ? { to: findMorePage("mortgage")?.webRoute, label: ACCOUNT.seeMortgage }
          : { to: findMorePage("debt")?.webRoute, label: ACCOUNT.seeDebts };
      expect(mobileLink).toEqual({ to: web.to, label: web.label });
    },
  );

  it.each([
    { name: "Barclaycard", type: "Credit Card" },
    { name: "Residential mortgage", type: "Mortgage" },
    { name: "Our mortgage", type: "Mortgage", accountSubtype: "btl_mortgage" },
    { name: "Home", type: "Property", accountSubtype: "home" },
    { name: "Student loan", type: "Student Loan" },
    { name: "Easy saver", type: "Saving", accountSubtype: "easy_access" },
    { name: "Bonds", type: "Bonds from a later backend" },
  ])("the subline under $name ($type)", async (account) => {
    const m = await mobile();
    const label =
      (account.accountSubtype && ACCOUNT_SUBTYPE_LABEL[account.accountSubtype]) ||
      TYPE_LABEL[account.type] ||
      account.type;
    expect(m.accountTypeSubtitle(account)).toBe(typeSubtitle(account.name, label) ?? null);
  });

  it.each([
    [null],
    [{ month: 11, year: 2026, source: "manual" }],
    [{ month: 10, year: 2026, source: "manual" }],
    [{ month: 10, year: 2026, source: "calculated" }],
    [{ month: 12, year: 2025, source: null }],
  ])("the date line for %j in November 2026", async (latest) => {
    const m = await mobile();
    const current = { month: 11, year: 2026 };
    expect(m.balanceDateLine(current, latest)).toBe(balanceDateLine({ current, latest }));
  });

  it("each month's note is web's Show data source word, a typed one Recorded", async () => {
    const m = await mobile();
    const row = (over: Partial<AccountChartRow>): AccountChartRow => ({
      month: 10,
      year: 2026,
      value: 1,
      ...over,
    });
    expect(m.accountMonthNote({ carried: true })).toBe(accountSourceLabel(row({ carried: true })));
    for (const source of ["calculated", "confirmed"]) {
      expect(m.accountMonthNote({ source })).toBe(accountSourceLabel(row({ source })));
      expect(m.accountMonthNote({ source })).toBe(accountSourceNote(source));
    }
    for (const source of ["manual", null, undefined]) {
      expect(m.accountMonthNote({ source })).toBe(accountSourceLabel(row({ source })));
    }
    expect(m.accountMonthNote({ source: "manual" })).toBe("Recorded");
  });

  it("the chart's hidden title, as web's AccountDetails passes it", async () => {
    const m = await mobile();
    // Web builds it inline: `${account?.name ?? "Account"} balance history`.
    expect(m.accountChartTitle("Residential mortgage")).toBe(
      "Residential mortgage balance history",
    );
    expect(m.accountChartTitle("")).toBe("Account balance history");
  });

  it.each([
    [[189_300, 188_750, 186_000], true],
    [[1000, 1300], false],
    [[1000, 1000.4], false],
  ])("the chart summary for %j, carried end %s", async (values, carried) => {
    const m = await mobile();
    const rows: Array<AccountChartRow> = values.map((value, i) => ({
      month: 5 + i,
      year: 2026,
      value,
      ...(carried && i === values.length - 1 && { carried: true }),
    }));
    // The app reads the change from the same engine selector.
    const change = selectSeriesChange(rows);
    expect(m.accountChartSummary("2026-05", change, carried)).toBe(
      accountChartSummary(rows, whole),
    );
  });
});

describe("the mobile net worth history says what web's says", () => {
  it("the fixed words", async () => {
    const { HISTORY } = await mobile();
    for (const key of [
      "title",
      "description",
      "heroLabel",
      "noChangeLabel",
      "noChangePrompt",
      "noEarlierMonth",
      "chartTitle",
      "chartDescription",
      "seeCheckIn",
      "emptyTitle",
      "emptyWithAccounts",
      "emptyNoAccounts",
      "showChanges",
    ] as const) {
      expect([key, HISTORY[key]]).toEqual([key, HISTORY_COPY[key]]);
    }
    expect(HISTORY.addEarlierMonths).toBe(`${HISTORY_COPY.addEarlierMonths} on the website`);
    expect(HISTORY.recorded).toBe(historySourceNote({ recorded: 1 }));
    expect(HISTORY.carriedForward).toBe(historySourceNote({ recorded: null }));
  });

  it("the months sit behind web's chart drawer words", async () => {
    // Web's ChartFigure titles its data drawer "Show data" (it reads "Hide data" while open).
    const { SHOW_DATA } = await mobile();
    expect(SHOW_DATA).toEqual({ show: "Show data", hide: "Hide data" });
  });

  it("the prompts, the months compared and the leave-out sentence", async () => {
    const m = await mobile();
    for (const n of [0, 1, 2]) {
      expect(m.fewMonthsPrompt(n)).toBe(fewMonthsPrompt(n));
    }
    expect(m.notRecordedPrompt("November")).toBe(notRecordedPrompt("November"));
    for (const series of [
      [
        { month: "2026-09", netWorth: 10_770, allCarried: false },
        { month: "2026-10", netWorth: 11_235, allCarried: false },
      ],
      [
        { month: "2025-12", netWorth: 100, allCarried: false },
        { month: "2026-01", netWorth: 50, allCarried: false },
      ],
    ]) {
      const { comparison } = selectRecordedMonthComparison(series, "2026-11");
      if (!comparison) {
        throw new Error("expected a comparison");
      }
      expect(m.comparedMonthsText(comparison)).toBe(comparedMonthsText(comparison));
    }
    for (const leftOut of [[], ["studentLoan"], ["homeValueMissing"]] as Array<
      Array<NetWorthLeftOut>
    >) {
      expect(m.basisSentence(leftOut)).toBe(basisSentence(leftOut));
    }
    expect(m.sentences("Up £100 since July 2026", "", "Next.")).toBe(
      sentences("Up £100 since July 2026", "", "Next."),
    );
  });

  it.each([
    // The home owner's series: May recorded to October, November carried.
    [[215_950, 218_525, 221_100, 223_675, 226_250, 228_825, 231_400], [6]],
    // A gap in August, and this month recorded.
    [[1000, 1100, 1100, 1300, 1250, 1250, 1500], [2]],
    [[500, 500, 500], []],
  ])("the chart summary for %j with carried months %j", async (values, carriedAt) => {
    const m = await mobile();
    const series = values.map((netWorth, i) => ({
      month: `2026-${String(5 + i).padStart(2, "0")}`,
      netWorth,
      allCarried: carriedAt.includes(i),
    }));
    const current = series.at(-1)?.month ?? "2026-11";
    const endCarried = series.at(-1)?.allCarried === true;
    const earlierCarried = series.slice(0, endCarried ? -1 : undefined).some((p) => p.allCarried);
    const change = selectSeriesChange(series.map((p) => ({ value: p.netWorth })));
    expect(m.historyChartSummary("2026-05", change, earlierCarried, endCarried)).toBe(
      chartSummary(series, current, whole),
    );
  });

  it("the summary below three months, the next check-in and the change words", async () => {
    const m = await mobile();
    expect(m.recordedForSentence("2026-10", 800)).toBe(
      recordedForSentence(formatMonth("2026-10"), m.pounds(800)),
    );
    expect(m.formatMonth("2026-10")).toBe(formatMonth("2026-10"));
    // The engine's date for no check-in day after November is done: 1 December.
    expect(m.nextCheckInLine("2026-12-01")).toBe(
      `Next check-in: ${nextCheckInDate({ today: "2026-11-20", checkInDay: null, lastRecordedMonth: "2026-11" })}`,
    );
    expect(m.changeByAccountCaption("2026-09", "2026-10")).toBe(
      changeByAccountCaption("2026-09", "2026-10"),
    );
    for (const change of [1200, -300, 0, 0.4, -0.4, 35]) {
      expect([change, m.formatSignedChange(change)]).toEqual([change, formatSignedChange(change)]);
      expect([change, m.spokenChange(change)]).toEqual([change, spokenChange(change)]);
    }
    for (const source of ["calculated", "confirmed", null, "manual"] as const) {
      expect(m.historySourceLabel(source)).toBe(historySourceLabel(source as never));
    }
    for (const [first, change] of [
      ["2026-05", 15_450],
      ["2026-05", -1200],
      ["2026-05", 0],
    ] as const) {
      const points = [
        { month: first, value: 0 },
        { month: "2026-11", value: change },
      ];
      // Without a carried end the chart summary is the change sentence alone.
      expect(m.accountChartSummary(first, selectSeriesChange(points), false)).toBe(
        changeSinceSentence(points, whole),
      );
    }
  });
});

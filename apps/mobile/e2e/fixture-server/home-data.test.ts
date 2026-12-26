/**
 * @jest-environment node
 */
/**
 * Home's data scenarios (E12 S5): `owner` and `renter`, the home-owning and renting households of
 * `apps/e2e/support/personas.ts` with six recorded months, and `malformed`. The households' figures
 * are copied (personas.ts imports Playwright), so the first tests pin them to the source. Since S5b
 * each also has a saved budget, and `renter-linked`, `scottish-refused`, `no-budget` and
 * `pension-only` give the other states; the figures on Home's cards, and on the strip the home
 * screen widgets show, are worked out by hand below.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AccountDetailListResponse,
  AccountListResponse,
  BudgetEntryListResponse,
  SnapshotCheckInsResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import {
  selectAccountBalance,
  selectAccountGroups,
  selectRecordedMonthComparison,
} from "@flump/finance-engine/accounts";
import { selectBudgetPageFromRows } from "@flump/finance-engine/budget";
import { selectHomeCardsFromRows } from "@flump/finance-engine/home-cards";
import { selectHomeStripFromRows } from "@flump/finance-engine/home-strip";
import type { HomeStrip } from "@flump/finance-engine/home-strip";
import {
  netWorthBasisFromProfile,
  PortfolioSnapshot,
  selectNetWorth,
  selectNetWorthChange,
  selectNetWorthTrend,
  selectSavedNetWorthSeries,
} from "@flump/finance-engine/net-worth";
import {
  EVERYTHING_ACCOUNTS,
  EVERYTHING_BUDGET,
  EVERYTHING_FACTS,
  HOMEOWNER_ACCOUNTS,
  HOMEOWNER_BUDGET,
  HOMEOWNER_FACTS,
  PERSONA_HISTORY_MONTHS,
  RENTER_ACCOUNTS,
  RENTER_BUDGET,
  RENTER_FACTS,
} from "./fixtures";
import type { PersonaAccount, PersonaBudgetRow } from "./fixtures";
import { fieldType, hasField, jsonArray, parseBody, stringField } from "./parse-body";
import { startFixtureServer } from "./server";
import type { FixtureServer } from "./server";
import { newSigningKey } from "./tokens";

/** A number as personas.ts writes it, with or without digit separators (38_500). */
const NUMBER = /^-?[\d._]+$/;

/** One key for the file: a fresh RSA key per test cost seconds of CI time. */
const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_home";
const REDIRECT = "flump://auth/callback";

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({
    port: 0,
    clientId: CLIENT_ID,
    // 25 November 2026, 12:00 London: the current month is 2026-11.
    now: () => Date.UTC(2026, 10, 25, 12, 0, 0),
    signingKey,
  });
});

afterEach(async () => {
  await server.close();
});

/** Signs in through the stand-in and returns a fetch with the access token. */
async function signedIn() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: "code",
    provider: "authkit",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  });
  const auth = await fetch(`${server.origin}/user_management/authorize?${query}`, {
    redirect: "manual",
  });
  const code = new URL(auth.headers.get("location") ?? "").searchParams.get("code") ?? "";
  const tokens = await fetch(`${server.origin}/user_management/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
    }),
  });
  const access_token = stringField(await tokens.json(), "access_token");
  return (path: string) =>
    fetch(`${server.origin}${path}`, { headers: { authorization: `Bearer ${access_token}` } });
}

async function heroFor(data: "owner" | "renter" | "everything" | "sample-homeowner") {
  server.setScenario({ data });
  const api = await signedIn();
  const accounts = AccountListResponse.parse(await (await api("/v1/accounts")).json());
  const details = AccountDetailListResponse.parse(await (await api("/v1/account-details")).json());
  const checkIns = SnapshotCheckInsResponse.parse(
    await (await api("/v1/snapshots/check-ins")).json(),
  );
  const profile = parseBody(UserProfileResponse, await (await api("/v1/user-profile")).json());
  // The same engine calls as web's Home loader and the app's useHomeData.
  const basis = netWorthBasisFromProfile(profile);
  const totals = selectNetWorth(new PortfolioSnapshot(accounts, details), basis);
  const series = selectSavedNetWorthSeries(accounts, details, "2026-11", basis);
  return {
    accounts,
    details,
    checkIns,
    totals,
    change: selectNetWorthChange(totals.netWorth, series, "2026-11"),
    trend: selectNetWorthTrend(series, { now: { month: "2026-11", netWorth: totals.netWorth } }),
  };
}

const field = (text: string, key: string) =>
  new RegExp(`\\b${key}: ("[^"]*"|-?[\\d._]+)`)
    .exec(text)?.[1]
    ?.replaceAll('"', "")
    .replace(NUMBER, (n) => n.replaceAll("_", ""));

describe("Home's households", () => {
  it.each([
    ["RENTER", RENTER_ACCOUNTS],
    ["HOMEOWNER", HOMEOWNER_ACCOUNTS],
    ["EVERYTHING", EVERYTHING_ACCOUNTS],
  ] as const)("%s's accounts are personas.ts's, figure for figure", (name, copied) => {
    const source = readFileSync(join(__dirname, "../../../e2e/support/personas.ts"), "utf8");
    expect(source).toContain(`export const HISTORY_MONTHS = ${PERSONA_HISTORY_MONTHS};`);
    const start = source.indexOf(`export const ${name}: Persona = {`);
    const block = source.slice(start, source.indexOf("budget:", start));
    // Each account's object literal in the persona, comments and whitespace removed.
    const objects = [...block.matchAll(/\{([^{}]*name: "[^"]+"[^{}]*)\}/g)].map((m) =>
      (m[1] ?? "").replaceAll(/\/\/[^\n]*/g, ""),
    );
    const keys = [
      "name",
      "type",
      "balance",
      "monthlyChange",
      "interestRate",
      "monthlyContribution",
      "termMonths",
      "studentLoanPlan",
      "ownership",
      "sharePercent",
      "fixedRateEndsInMonths",
    ] as const;
    const fromSource = objects.map((text) =>
      Object.fromEntries(
        keys.flatMap((k) => (field(text, k) === undefined ? [] : [[k, field(text, k)]])),
      ),
    );
    const fromCopy = copied.map((a: PersonaAccount) =>
      Object.fromEntries(keys.flatMap((k) => (a[k] === undefined ? [] : [[k, String(a[k])]]))),
    );
    expect(fromCopy).toEqual(fromSource);
  });

  it("the renter: six recorded months, the student loan left out, as web's Home shows it", async () => {
    const { details, checkIns, totals, change, trend } = await heroFor("renter");
    expect(new Set(details.map((d) => `${d.year}-${d.month}`)).size).toBe(6);
    expect(checkIns.latestCompletedMonth).toBe("2026-10");
    // 1,300 + 3,200 + 9,000 - 1,800; the student loan is not counted by default.
    expect(totals.netWorth).toBe(11_700);
    expect(totals.leftOut).toEqual(["studentLoan"]);
    // October: 1,280 + 3,050 + 8,740 - 1,835.
    expect(change).toEqual({ priorMonth: "2026-10", change: 465 });
    // £465 a month: 20 + 150 + 260 in, and £35 off the card. November has no check-in yet, so
    // today's 11,700 is the seventh bar.
    expect(trend?.bars.map((b) => [b.month, b.netWorth, b.isToday])).toEqual([
      ["2026-05", 8910, false],
      ["2026-06", 9375, false],
      ["2026-07", 9840, false],
      ["2026-08", 10_305, false],
      ["2026-09", 10_770, false],
      ["2026-10", 11_235, false],
      ["2026-11", 11_700, true],
    ]);
  });

  it("the marketing site's sample homeowner: £40,000 net worth, the package's own accounts", async () => {
    const { accounts, totals, trend } = await heroFor("sample-homeowner");
    // finance-engine SAMPLE_HOUSEHOLDS.homeowner: 5,000 + 21,000 + 175,000 - 155,000 - 1,200 - 4,800.
    expect(totals.netWorth).toBe(40_000);
    expect(accounts.map((a) => a.name)).toEqual(
      SAMPLE_HOUSEHOLDS.homeowner.fixture.accounts.map((a) => a.name),
    );
    expect(trend?.recordedCount).toBe(6);
    // The fixed rate ends on the sample's own date, whatever the server's clock says.
    expect(accounts.find((a) => a.type === "Mortgage")?.fixedRateEndDate).toBe("2028-09-30");
  });

  it("the home owner: the home and mortgage counted, a change since October", async () => {
    const { accounts, totals, change, trend } = await heroFor("owner");
    expect(accounts.find((a) => a.name === "Residential mortgage")?.balance).toBe(-186_000);
    // 3,400 + 7,600 + 10,000 + 310,000 - 186,000 + 96,000 - 8,400 - 1,200.
    expect(totals.netWorth).toBe(231_400);
    expect(totals.leftOut).toEqual([]);
    // October: 3,360 + 7,380 + 9,865 + 309,500 - 186,550 + 95,100 - 8,610 - 1,220.
    expect(change).toEqual({ priorMonth: "2026-10", change: 2575 });
    // Six recorded months, then today's 231,400 for November, which has no check-in yet.
    expect(trend?.recordedCount).toBe(6);
    expect(trend?.bars).toHaveLength(7);
    expect(trend?.bars.at(-2)).toMatchObject({
      month: "2026-10",
      netWorth: 228_825,
      latest: false,
    });
    expect(trend?.bars.at(-1)).toMatchObject({
      month: "2026-11",
      netWorth: 231_400,
      latest: true,
      isToday: true,
    });
  });

  it("everything: the net worth is the prototype's £641,700, joint accounts at 50%", async () => {
    const { totals, accounts } = await heroFor("everything");
    // Assets: joint current 4,800 x 50% = 2,400; 2,350; 5,600; 12,400; 20,000; 86,500; 31,200;
    // joint home 525,000 x 50% = 262,500; rental flat 230,000; pensions 241,000 + 58,700.
    // Total 952,650. Owed: joint mortgage 312,000 x 50% = 156,000; buy-to-let 138,000; card
    // 2,650; car finance 14,300 = 310,950. The student loan is not counted by default.
    // 952,650 - 310,950 = 641,700.
    expect(accounts.find((a) => a.name === "Residential mortgage")).toMatchObject({
      ownership: "joint",
      sharePercent: 50,
    });
    expect(totals.netWorth).toBe(641_700);
  });

  it("malformed: GET /accounts has an account with no balance, which the contract refuses", async () => {
    server.setScenario({ data: "malformed" });
    const api = await signedIn();
    // Deliberately outside the contract, so read with guards rather than the schema.
    const body = jsonArray(await (await api("/v1/accounts")).json());
    expect(body).toHaveLength(6);
    expect(hasField(body[0], "balance")).toBe(false);
    expect(body.slice(1).every((a) => fieldType(a, "balance") === "number")).toBe(true);
    expect(AccountListResponse.safeParse(body).success).toBe(false);
  });
});

/** personas.ts's source text, and one persona's block of it. */
function personaBlock(name: string, from: string, to: string): string {
  const source = readFileSync(join(__dirname, "../../../e2e/support/personas.ts"), "utf8");
  const start = source.indexOf(`export const ${name}: Persona = {`);
  const at = source.indexOf(from, start);
  return source.slice(at, source.indexOf(to, at));
}

/** 25 November 2026 (2026/27, confirmed rates) and 10 May 2027 (2027/28, provisional, no Scottish rates). */
const NOV_2026 = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
const MAY_2027 = new Date(Date.UTC(2027, 4, 10, 12, 0, 0));

type HomeData =
  | "owner"
  | "sample-homeowner"
  | "renter"
  | "renter-linked"
  | "scottish-refused"
  | "no-budget"
  | "pension-only";

/** The rows useHomeData reads for Home's cards and the home screen widgets' strip. */
async function rowsFor(data: HomeData, today: Date) {
  server.setScenario({ data });
  const api = await signedIn();
  const accounts = AccountListResponse.parse(await (await api("/v1/accounts")).json());
  const details = AccountDetailListResponse.parse(await (await api("/v1/account-details")).json());
  const budgetEntries = BudgetEntryListResponse.parse(
    await (await api("/v1/budget-entries")).json(),
  );
  const profile = UserProfileResponse.parse(await (await api("/v1/user-profile")).json());
  return { accounts, details, budgetEntries, profile, today };
}

/** The strip as the app builds it from the served bodies, on the device's date. */
async function stripFor(data: HomeData, today = NOV_2026): Promise<HomeStrip> {
  return selectHomeStripFromRows(await rowsFor(data, today));
}

const shown = <T>(card: { hasData: boolean }, figure: T) => (card.hasData ? figure : null);

/** The figure on each section card, null where Home draws no card. */
async function cardFiguresFor(data: HomeData) {
  const { budget, savings, pension, mortgage, debt } = selectHomeCardsFromRows(
    await rowsFor(data, NOV_2026),
  );
  return {
    budget: shown(budget, budget.spending),
    savings: shown(savings, savings.balance),
    pension: shown(pension, pension.balance),
    mortgage: shown(mortgage, mortgage.balance),
    debt: debt.hasData,
  };
}

describe("Home's section cards in each household", () => {
  it("the renter: spending, savings, the pension pot and a debt, with no mortgage", async () => {
    // Spending 1,615 + 195 = 1,810.
    expect(await cardFiguresFor("renter")).toEqual({
      budget: 1810,
      savings: 3200,
      pension: 9000,
      mortgage: null,
      debt: true,
    });
  });

  it("the home owner: both savings pots added up, and the mortgage", async () => {
    // Spending 2,675 + 340 = 3,015. Savings 7,600 + 10,000 = 17,600.
    expect(await cardFiguresFor("owner")).toMatchObject({
      budget: 3015,
      savings: 17_600,
      mortgage: 186_000,
      debt: true,
    });
  });

  it("a missing budget or debt has no card, and the others stay", async () => {
    expect(await cardFiguresFor("no-budget")).toMatchObject({ budget: null, savings: 3200 });
    expect(await cardFiguresFor("pension-only")).toMatchObject({ pension: 9000, debt: false });
  });
});

/**
 * A strip card with its working set aside once checked. The engine call that builds a card's
 * figure also builds its working (W5, law 16), and that working must end on the figure shown.
 */
function setAsideWorking(cell: HomeStrip["first"] | HomeStrip["second"]) {
  if (!("figure" in cell)) {
    return cell;
  }
  const { working, ...rest } = cell;
  expect(working?.kind === "sum" ? working.total : null).toBe(cell.figure);
  return rest;
}

/** The strip's figures, each card's working checked and set aside. */
function figuresOf(strip: HomeStrip) {
  return { ...strip, first: setAsideWorking(strip.first), second: setAsideWorking(strip.second) };
}

describe("Home's strip in each household (S5b)", () => {
  it.each([
    ["RENTER", RENTER_BUDGET],
    ["HOMEOWNER", HOMEOWNER_BUDGET],
    ["EVERYTHING", EVERYTHING_BUDGET],
  ] as const)("%s's budget is personas.ts's, row for row", (name, copied) => {
    const block = personaBlock(name, "budget: [", "],");
    const fromSource = [...block.matchAll(/\{([^{}]*)\}/g)].map((m) => {
      const text = m[1] ?? "";
      const field = (key: string) =>
        new RegExp(`\\b${key}: ("[^"]*"|-?[\\d._]+|true|false)`)
          .exec(text)?.[1]
          ?.replaceAll('"', "")
          .replace(NUMBER, (n) => n.replaceAll("_", ""));
      return Object.fromEntries(
        [
          "name",
          "category",
          "amount",
          "isIncome",
          "isEssential",
          "ownership",
          "sharePercent",
        ].flatMap((k) => (field(k) === undefined ? [] : [[k, field(k)]])),
      );
    });
    const fromCopy = copied.map((row: PersonaBudgetRow) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, String(v)])),
    );
    expect(fromCopy).toEqual(fromSource);
  });

  it.each([
    ["RENTER", RENTER_FACTS],
    ["HOMEOWNER", HOMEOWNER_FACTS],
    ["EVERYTHING", EVERYTHING_FACTS],
  ] as const)("%s's profile answers are personas.ts's", (name, facts) => {
    // Digit separators (32_000) dropped, as the facts hold plain numbers.
    const block = personaBlock(name, "profile: {", "accounts:").replaceAll(/(\d)_(?=\d)/g, "$1");
    for (const [key, value] of Object.entries(facts)) {
      expect(block).toContain(`${key}: ${JSON.stringify(value).replaceAll(",", ", ")}`);
    }
  });

  it("the renter: £125 left over from the typed budget and £1,800 owed (acceptance 1)", async () => {
    // Income 2,085. Essentials 950 + 115 + 80 + 40 + 250 + 120 + 60 = 1,615; other spending
    // 90 + 25 + 80 = 195; savings 150. Left over 2,085 - 1,615 - 195 - 150 = 125. Owed: the
    // credit card's 1,800; the student loan is not consumer debt, and with debt no pension card.
    const strip = await stripFor("renter");
    // The left over working: 2,085 money in - (1,615 + 195 =) 1,810 going out (spending only,
    // owner answer 3B) - 150 saved = 125.
    const first = strip.first.kind === "leftOver" ? strip.first.working : null;
    expect(
      first?.kind === "sum" ? first.parts.map((p) => [p.labelKey, p.sign, p.amount]) : null,
    ).toEqual([
      ["moneyIn", "+", 2085],
      ["goingOut", "-", 1810],
      ["saved", "-", 150],
    ]);
    // The owed working: the credit card's 1,800 alone.
    const second = strip.second.kind === "owed" ? strip.second.working : null;
    expect(second?.kind === "sum" ? second.parts.map((p) => [p.label, p.amount]) : null).toEqual([
      ["Credit card", 1800],
    ]);
    expect(figuresOf(strip)).toEqual({
      first: { kind: "leftOver", figure: 125, leavesOut: null },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: null,
    });
  });

  it("the sample homeowner: £307 left over and £6,000 owed, as the marketing site shows", async () => {
    // Take-home 2,277 less 800 + 280 + 300 + 150 + 250 + 190 = 1,970. Owed: card 1,200 + loan 4,800.
    expect(figuresOf(await stripFor("sample-homeowner"))).toEqual({
      first: { kind: "leftOver", figure: 307, leavesOut: null },
      second: { kind: "owed", figure: 6000 },
      collapsed: false,
      ratesNotice: null,
    });
  });

  it("the sample homeowner's Budget asks for nothing to be added: every line is linked", async () => {
    const page = selectBudgetPageFromRows(await rowsFor("sample-homeowner", NOV_2026));
    expect(page.linkOffers).toEqual([]);
    expect(page.accountLinkOffers).toEqual([]);
  });

  it("the home owner: £135 left over and £9,600 owed", async () => {
    // Income 3,450. Essentials 1,250 + 190 + 140 + 45 + 55 + 30 + 265 + 520 + 180 = 2,675; other
    // spending 120 + 40 + 180 = 340; savings 100 + 200 = 300. Left over 3,450 - 2,675 - 340 - 300
    // = 135. Owed: the car loan's 8,400 and the card's 1,200 = 9,600; the mortgage is not
    // consumer debt.
    expect(figuresOf(await stripFor("owner"))).toEqual({
      first: { kind: "leftOver", figure: 135, leavesOut: null },
      second: { kind: "owed", figure: 9600 },
      collapsed: false,
      ratesNotice: null,
    });
  });

  it("renter-linked: the take-home worked out from the salary, £127 left over, no notice in 2026/27", async () => {
    const budget = BudgetEntryListResponse.parse(
      await (await (await signedInAs("renter-linked"))("/v1/budget-entries")).json(),
    );
    const income = budget.find((row) => row.isIncome);
    expect([income?.linkKind, income?.amount]).toEqual(["take_home", 0]);
    // 2026/27, salary 32,000: pension 5% = 1,600 (net pay). Tax (32,000 - 1,600 - 12,570) x 20%
    // = 3,566. NI (32,000 - 12,570) x 8% = 1,554.40. Plan 2 (32,000 - 29,385) x 9% = 235.35.
    // Take-home 32,000 - 1,600 - 3,566 - 1,554.40 - 235.35 = 25,044.25 a year, 2,087 a month.
    // Left over 2,087 - 1,615 - 195 - 150 = 127.
    expect(figuresOf(await stripFor("renter-linked"))).toEqual({
      first: { kind: "leftOver", figure: 127, leavesOut: null },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: null,
    });
  });

  it("renter-linked in 2027/28: the same figure with the provisional rates notice", async () => {
    // 2027/28 keeps 2026/27's allowance, bands, NI and Plan 2 threshold, so 127 again.
    expect(figuresOf(await stripFor("renter-linked", MAY_2027))).toEqual({
      first: { kind: "leftOver", figure: 127, leavesOut: null },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: {
        calendarYear: "2027/28",
        ratesYear: "2027/28",
        isFallback: false,
        kind: "provisional",
      },
    });
  });

  it("scottish-refused: refused in 2027/28, which has no Scottish rates; a figure in 2026/27", async () => {
    expect((await stripFor("scottish-refused", MAY_2027)).first).toEqual({
      kind: "refused",
      notice:
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    });
    // 2026/27 has Scottish rates: a figure, not a refusal (the device's date decides which).
    expect((await stripFor("scottish-refused")).first.kind).toBe("leftOver");
  });

  it("no-budget: the one prompt, which hides what is owed", async () => {
    const strip = await stripFor("no-budget");
    expect(strip.first).toEqual({ kind: "unset" });
    expect(strip.collapsed).toBe(true);
  });

  it("pension-only: £125 left over and the £9,000 pension, with no debt", async () => {
    // The renter's budget, so 125 as above; the one pension pot holds 9,000.
    expect(figuresOf(await stripFor("pension-only"))).toEqual({
      first: { kind: "leftOver", figure: 125, leavesOut: null },
      second: { kind: "pension", figure: 9000 },
      collapsed: false,
      ratesNotice: null,
    });
  });

  it("the canned data has no budget, and unavailable answers 503", async () => {
    const api = await signedIn();
    expect(await (await api("/v1/budget-entries")).json()).toEqual([]);
    server.setScenario({ data: "unavailable" });
    expect((await api("/v1/budget-entries")).status).toBe(503);
  });
});

async function signedInAs(data: HomeData) {
  server.setScenario({ data });
  return signedIn();
}

/** The accounts screens' figures for a data scenario, from the engine calls the app makes. */
async function accountsFor(data: "joint" | "twoMonths") {
  server.setScenario({ data });
  const api = await signedIn();
  const accounts = AccountListResponse.parse(await (await api("/v1/accounts")).json());
  const details = AccountDetailListResponse.parse(await (await api("/v1/account-details")).json());
  const profile = parseBody(UserProfileResponse, await (await api("/v1/user-profile")).json());
  const basis = netWorthBasisFromProfile(profile);
  const totals = selectNetWorth(new PortfolioSnapshot(accounts, details), basis);
  const rows = accounts.map((a) => ({
    name: a.name,
    type: a.type,
    balance: selectAccountBalance(
      a,
      details.filter((d) => d.accountId === a.id),
      "2026-11",
    ).balance,
  }));
  const series = selectSavedNetWorthSeries(accounts, details, "2026-11", basis);
  return {
    totals,
    groups: selectAccountGroups(rows, totals.leftOut),
    history: selectRecordedMonthComparison(series, "2026-11"),
  };
}

const pairs = (rows: ReadonlyArray<{ name: string; balance?: number | null }>) =>
  rows.map((r) => [r.name, r.balance]);

describe("the accounts screens' households (S6)", () => {
  it("joint: half the mortgage and home, the overdrawn account owed", async () => {
    const { totals, groups, history } = await accountsFor("joint");
    // Own 4,000 + half of 310,000 = 159,000; owe 350 + half of 186,000 = 93,350.
    expect([totals.totalAssets, totals.totalLiabilities, totals.netWorth]).toEqual([
      159_000, 93_350, 65_650,
    ]);
    expect(pairs(groups.own)).toEqual([
      ["Easy access savings", 4000],
      ["Home", 155_000],
    ]);
    expect(pairs(groups.owe)).toEqual([
      ["Current account", 350],
      ["Residential mortgage", 93_000],
    ]);
    // October 3,900 + 154,750 - 200 - 93,275 = 65,175; September 3,800 + 154,500 + 120
    // - 93,550 = 64,870; 65,175 - 64,870 = 305.
    expect(history.comparison?.netWorthChange).toBe(305);
    expect(history.recordedMonths).toBe(2);
  });

  it("twoMonths: two recorded months, below the chart's three", async () => {
    const { totals, history } = await accountsFor("twoMonths");
    // 1,300 + 2,150.
    expect(totals.netWorth).toBe(3450);
    // October 1,200 + 2,100 = 3,300; September 1,000 + 2,000 = 3,000.
    expect(history.comparison?.netWorthChange).toBe(300);
    expect(history.recordedMonths).toBe(2);
  });
});

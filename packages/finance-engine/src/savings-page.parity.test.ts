// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PERSONAS } from "./picture/__fixtures__/index.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { selectSavingsPage, selectSavingsPageFromRows } from "./savings-page.js";

/**
 * Phone equals web (E12 S12, plan 9.10e test 2): the mobile app's one call from the API rows gives
 * the same Savings page as web's path, which reads the total and the ISA figure from the shared
 * picture its loader builds (`buildFinancialPicture`) and hands them to `selectSavingsPage`.
 */

interface Rows {
  accounts: Array<RawAccount>;
  details: Array<RawAccountDetail>;
}

afterEach(() => {
  vi.useRealTimers();
});

function bothPaths(rows: Rows, today: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(today));
  // Web: the loader's picture, then the page's sums over its figures (routes/app.savings.tsx).
  const picture = buildFinancialPicture(
    financialPictureInputFromRows({ accounts: rows.accounts, accountDetails: rows.details }),
    { asOf: new Date(today) },
  );
  const web = selectSavingsPage({
    accounts: rows.accounts,
    details: rows.details,
    savingsBalance: picture.savings.balance,
    savingsBalanceWorking: picture.savings.working,
    isaAllowanceUsed: picture.isaAllowanceUsed,
    isaAllowanceWorking: picture.isaAllowanceWorking,
  });
  // The phone: one call from the rows.
  const {
    recordedReturns: _returns,
    ratesContext: _rates,
    ...phone
  } = selectSavingsPageFromRows({
    accounts: rows.accounts,
    details: rows.details,
    today: new Date(today),
    currentMonth: today.slice(0, 7),
  });
  return { web, phone };
}

describe("phone equals web: the engine's persona fixtures", () => {
  it.each(Object.entries(PERSONAS))("%s", (_name, { fixture: persona }) => {
    const { web, phone } = bothPaths(
      { accounts: persona.accounts, details: persona.details },
      "2026-11-20T12:00:00Z",
    );
    expect(phone).toEqual(web);
  });
});

/** The savings rows of the renter and home owner households of apps/e2e/support/personas.ts. */
const OWNER: Rows = {
  accounts: [
    { id: "o-cur", name: "Current account", type: "Current", balance: 3400 },
    {
      id: "o-easy",
      name: "Easy access savings",
      type: "Saving",
      balance: 7600,
      interestRate: 4,
      monthlyContribution: 200,
    },
    {
      id: "o-isa",
      name: "Cash ISA",
      type: "Saving",
      balance: 10_000,
      interestRate: 4.2,
      monthlyContribution: 100,
    },
    { id: "o-pen", name: "Workplace pension", type: "Pension", balance: 96_000 },
  ],
  details: [],
};

const RENTER: Rows = {
  accounts: [
    { id: "r-cur", name: "Current account", type: "Current", balance: 1300 },
    {
      id: "r-easy",
      name: "Easy access savings",
      type: "Saving",
      balance: 3200,
      interestRate: 4,
      monthlyContribution: 150,
    },
    { id: "r-card", name: "Credit card", type: "Credit Card", balance: -1800 },
  ],
  details: [],
};

describe("phone equals web: the owner and renter, with figures by hand", () => {
  it("the home owner", () => {
    const { web, phone } = bothPaths(OWNER, "2026-11-20T12:00:00Z");
    expect(phone).toEqual(web);
    // By hand: 7,600 + 10,000 = 17,600 in 2 accounts; 200 + 100 = 300 a month; the Cash ISA's
    // 100 a month for the 8 months from 6 April to 20 November = 800; interest 304 + 43.69 + 420
    // + 22.93 = 790.62, so 791 (savings-interest.ts compounds the monthly amounts at the AER).
    expect(phone.total).toBe(17_600);
    expect(phone.accountCount).toBe(2);
    expect(phone.monthly).toBe(300);
    expect(phone.isaUsed).toBe(800);
    expect(phone.strip.map((c) => [c.key, c.value])).toEqual([
      ["monthly", 300],
      ["interest", 791],
      ["isa", 800],
    ]);
  });

  it("the renter", () => {
    const { web, phone } = bothPaths(RENTER, "2026-11-20T12:00:00Z");
    expect(phone).toEqual(web);
    // By hand: one account of 3,200 with 150 a month; interest 128 + 32.77 = 160.77, so 161; no
    // ISA account, so no ISA card.
    expect(phone.total).toBe(3200);
    expect(phone.strip.map((c) => [c.key, c.value])).toEqual([
      ["monthly", 150],
      ["interest", 161],
    ]);
  });
});

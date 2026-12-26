import { describe, expect, it } from "vite-plus/test";
import {
  BusinessInvitationTokenRequest,
  BusinessOverviewResponse,
  BusinessYearPackQuery,
  CreateBusinessCostChangeRequest,
  CreateBusinessPaymentChangeRequest,
  RepayBusinessPaymentsRequest,
  SaveBusinessBalanceRequest,
  SaveBusinessCostRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
  SaveBusinessPaymentRequest,
  SaveBusinessPersonRequest,
  SaveBusinessRequest,
  UpdateBusinessCostChangeRequest,
  UpdateBusinessPaymentChangeRequest,
} from "./business.js";

const cost = {
  name: "Domain",
  paidTo: null,
  amount: 59.99,
  original: null,
  frequency: "yearly",
  status: "active",
  dueDate: "2027-12-07",
  sharePercent: null,
  notes: null,
};
const ok = (over: object) => SaveBusinessCostRequest.safeParse({ ...cost, ...over }).success;

describe("business requests", () => {
  it("takes a cost, and trims its names", () => {
    expect(SaveBusinessCostRequest.parse({ ...cost, name: " Domain ", paidTo: " Host " })).toEqual({
      ...cost,
      paidTo: "Host",
    });
    expect(SaveBusinessRequest.parse({ name: " Acme Ltd " })).toEqual({ name: "Acme Ltd" });
    expect(SaveBusinessRequest.safeParse({ name: "  " }).success).toBe(false);
  });

  it("needs an amount unless the cost is pay as you go", () => {
    expect(ok({ amount: null })).toBe(false);
    expect(ok({ amount: null, frequency: "as-you-go" })).toBe(true);
    expect(ok({ amount: 12, frequency: "as-you-go" })).toBe(true);
  });

  it("takes a price in another currency only beside an amount", () => {
    const original = { amount: 99, currency: "USD", rate: 1.32 };
    expect(ok({ original })).toBe(true);
    expect(ok({ original: { ...original, rate: null } })).toBe(true);
    expect(ok({ original: { ...original, rate: 0 } })).toBe(false);
    expect(ok({ original, amount: null, frequency: "as-you-go" })).toBe(false);
  });

  it.each([0, -1, 0.001, 10.005, 1e10])("refuses an amount of %s", (amount) => {
    expect(ok({ amount })).toBe(false);
  });

  it("takes a business share from 1 to 99", () => {
    expect([0, 1, 50.5, 99, 100].map((sharePercent) => ok({ sharePercent }))).toEqual([
      false,
      true,
      false,
      true,
      false,
    ]);
  });

  it("refuses a date that is not one, and a field it does not know", () => {
    expect(ok({ dueDate: "2027-02-30" })).toBe(false);
    expect(ok({ claimable: true })).toBe(false);
  });
});

describe("business payment requests", () => {
  const ID = "5f0c6a1e-6f0b-4a37-9d0e-0a3c1f1f8a10";
  const payment = {
    costId: ID,
    name: "Domain",
    paidTo: null,
    amount: 59.99,
    original: null,
    paidOn: "2026-12-07",
    paidBy: "owner",
    sharePercent: null,
    repaidOn: null,
    notes: null,
  };
  const pays = (over: object) =>
    SaveBusinessPaymentRequest.safeParse({ ...payment, ...over }).success;

  it("takes a payment for a cost or for none, and always has an amount and a day", () => {
    expect(SaveBusinessPaymentRequest.parse(payment)).toEqual(payment);
    expect(pays({ costId: null })).toBe(true);
    expect(pays({ amount: null })).toBe(false);
    expect(pays({ paidOn: null })).toBe(false);
    expect(pays({ receiptKey: "receipts/x" })).toBe(false);
  });

  it("says who paid only for somebody's own money", () => {
    expect([pays({ paidByMemberId: ID }), pays({ paidByMemberId: null })]).toEqual([true, true]);
    expect(pays({ paidByMemberId: ID, paidBy: "business" })).toBe(false);
    expect(pays({ paidByMemberId: null, paidBy: "business" })).toBe(true);
  });

  it("can be repaid only when the owner paid", () => {
    expect(pays({ repaidOn: "2026-12-22" })).toBe(true);
    expect(pays({ repaidOn: "2026-12-22", paidBy: "business" })).toBe(false);
    expect(pays({ paidBy: "business" })).toBe(true);
  });

  it("repays each payment once, against the total that was shown", () => {
    const repay = (over: object) =>
      RepayBusinessPaymentsRequest.safeParse({
        paymentIds: [ID],
        total: 59.99,
        repaidOn: "2026-12-22",
        ...over,
      }).success;
    expect(repay({})).toBe(true);
    expect(repay({ paymentIds: [] })).toBe(false);
    expect(repay({ paymentIds: [ID, ID] })).toBe(false);
    expect(repay({ total: 0 })).toBe(false);
  });
});

const balances = (balance: unknown) => SaveBusinessBalanceRequest.safeParse({ balance }).success;

describe("business date, money in and balance requests", () => {
  const date = {
    name: "First accounts",
    dueOn: "2028-09-22",
    repeats: "never",
    doneOn: null,
    notes: null,
  };
  const money = {
    name: "Sales",
    amount: 12.5,
    receivedOn: "2026-12-31",
    kind: "sales",
    notes: null,
  };
  const dates = (over: object) => SaveBusinessDateRequest.safeParse({ ...date, ...over }).success;
  const comesIn = (over: object) =>
    SaveBusinessMoneyInRequest.safeParse({ ...money, ...over }).success;

  it("takes a deadline that always has a day, however often it comes round", () => {
    expect(SaveBusinessDateRequest.parse(date)).toEqual(date);
    for (const repeats of ["never", "monthly", "quarterly", "yearly"]) {
      expect(dates({ repeats, doneOn: "2027-01-01" }), repeats).toBe(true);
    }
    expect(dates({ dueOn: null })).toBe(false);
    expect(dates({ repeats: "weekly" })).toBe(false);
    expect(dates({ businessId: "x" })).toBe(false);
  });

  it("takes money in above nothing, of a kind it knows", () => {
    expect(SaveBusinessMoneyInRequest.parse(money)).toEqual(money);
    expect(comesIn({ kind: "owner" }) && comesIn({ kind: "other" })).toBe(true);
    expect(comesIn({ kind: "gift" })).toBe(false);
    expect(comesIn({ amount: 0 })).toBe(false);
    expect(comesIn({ receivedOn: null })).toBe(false);
  });

  it("takes a balance with its day, below zero too, or none", () => {
    expect(balances({ amount: -20.01, date: "2026-12-24" })).toBe(true);
    expect(balances(null)).toBe(true);
    expect(balances({ amount: 20 })).toBe(false);
    expect(balances({ amount: 20.001, date: "2026-12-24" })).toBe(false);
  });
});

it("takes a person by name, as a director or a bookkeeper", () => {
  expect(SaveBusinessPersonRequest.parse({ name: " Priya ", role: "director" })).toEqual({
    name: "Priya",
    role: "director",
  });
  expect(SaveBusinessPersonRequest.safeParse({ name: "Priya", role: "owner" }).success).toBe(false);
  expect(SaveBusinessPersonRequest.safeParse({ name: " ", role: "director" }).success).toBe(false);
});

const taken = (token: string) => BusinessInvitationTokenRequest.safeParse({ token }).success;

it("takes a link's token as it was made, and nothing else", () => {
  expect([taken("a".repeat(43)), taken("a".repeat(42)), taken(`${"a".repeat(42)}=`)]).toEqual([
    true,
    false,
    false,
  ]);
});

it("reads the overview of a backend that has costs but no payments yet", () => {
  expect(BusinessOverviewResponse.parse({ business: null, costs: [] })).toEqual({
    business: null,
    costs: [],
    payments: [],
    dates: [],
    moneyIn: [],
    people: [],
    access: null,
    currency: null,
  });
});

const isPeriod = (from: string, to: string) =>
  BusinessYearPackQuery.safeParse({ from, to }).success;

describe("BusinessYearPackQuery", () => {
  it("takes one day, a year and the 18 months a first year can be, leap day included", () => {
    expect(isPeriod("2026-12-31", "2026-12-31")).toBe(true);
    expect(isPeriod("2026-01-01", "2026-12-31")).toBe(true);
    expect(isPeriod("2027-07-01", "2028-12-31")).toBe(true);
  });

  it("refuses days the wrong way round, longer than that, or missing", () => {
    expect(isPeriod("2026-12-31", "2026-12-30")).toBe(false);
    expect(isPeriod("2027-07-01", "2029-01-02")).toBe(false);
    expect(isPeriod("2026-02-30", "2026-12-31")).toBe(false);
    expect(BusinessYearPackQuery.safeParse({ from: "2026-01-01" }).success).toBe(false);
  });
});

const takes = (over: object) =>
  CreateBusinessCostChangeRequest.safeParse({ name: "Usage", frequency: "monthly", ...over })
    .success;

describe("what an AI app may stage for a business", () => {
  const empty = { paidTo: null, original: null, sharePercent: null, notes: null };

  it("fills in what a new cost leaves out, as an empty form would", () => {
    const hosting = { name: " Hosting ", amount: 12, frequency: "monthly" };
    expect(CreateBusinessCostChangeRequest.parse(hosting)).toEqual({
      ...empty,
      name: "Hosting",
      amount: 12,
      frequency: "monthly",
      status: "active",
      dueDate: null,
    });
  });

  it("holds a new cost to the form's rules", () => {
    const original = { amount: 99, currency: "USD", rate: null };
    expect(takes({})).toBe(false);
    expect(takes({ frequency: "as-you-go" })).toBe(true);
    expect(takes({ frequency: "as-you-go", original })).toBe(false);
    expect(takes({ amount: 75, original })).toBe(true);
    expect(takes({ amount: 75, frequency: undefined })).toBe(false);
    expect(takes({ amount: 75, receipt: "a.pdf" })).toBe(false);
  });

  it("needs a new payment to say who paid, and fills in the rest", () => {
    const paid = { name: "Hosting", amount: 12, paidOn: "2026-12-03" };
    expect(CreateBusinessPaymentChangeRequest.safeParse(paid).success).toBe(false);
    expect(CreateBusinessPaymentChangeRequest.parse({ ...paid, paidBy: "business" })).toEqual({
      ...empty,
      ...paid,
      paidBy: "business",
      costId: null,
      repaidOn: null,
    });
    const repaid = (paidBy: string) =>
      CreateBusinessPaymentChangeRequest.safeParse({ ...paid, paidBy, repaidOn: "2026-12-20" })
        .success;
    expect([repaid("owner"), repaid("business")]).toEqual([true, false]);
  });

  it("keeps an edit to the fields it was sent", () => {
    expect(UpdateBusinessCostChangeRequest.parse({ amount: 80 })).toEqual({ amount: 80 });
    expect(UpdateBusinessPaymentChangeRequest.parse({ repaidOn: null })).toEqual({
      repaidOn: null,
    });
    expect(UpdateBusinessPaymentChangeRequest.safeParse({ receiptFilename: null }).success).toBe(
      false,
    );
  });
});

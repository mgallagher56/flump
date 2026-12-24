import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { QueryClient } from "@tanstack/react-query";
import { OFFLINE_EDITS } from "../../copy/offline";
import type { QueuedEdit } from "../../data/outbox";
import { queryKeys } from "../../data/queryKeys";
import { keptCostEdit } from "../../data/splitCostsTestData";
import {
  accountAsksOwed,
  accountName,
  changeName,
  changesToCheck,
  clashFields,
  shownValue,
} from "./useChangesToCheck";

const edit = (over: Partial<QueuedEdit>): QueuedEdit => ({
  id: "e1",
  kind: "budget.update",
  queuedAt: 0,
  target: "b1",
  body: {},
  ...over,
});

describe("shownValue", () => {
  it("shows money with pence, a share with its sign, a choice in its form's words, dates in en-GB and none", () => {
    expect(shownValue("amount", 40)).toBe("£40.00");
    // Numeric strings from older rows read the same as numbers.
    expect(shownValue("balance", "-1234.5")).toBe("-£1,234.50");
    expect(shownValue("interestRate", 4.5)).toBe("4.50%");
    expect(shownValue("isEssential", true)).toBe("Essential");
    expect(shownValue("isEssential", false)).toBe("Flexible");
    expect(shownValue("isIncome", true)).toBe("Money in");
    expect(shownValue("isCurrent", false)).toBe("Off");
    expect(shownValue("fixedRateEndDate", "2027-03-01")).toBe("1 Mar 2027");
    expect(shownValue("ownership", "joint")).toBe("Joint");
    expect(shownValue("frequency", "annual")).toBe("Yearly");
    expect(shownValue("notes", null)).toBe(OFFLINE_EDITS.none);
    expect(shownValue("name", "Gym")).toBe("Gym");
    expect(shownValue("endMonth", "2027-08")).toBe("August 2027");
    expect(shownValue("startMonth", null)).toBe(OFFLINE_EDITS.none);
    expect(
      shownValue("amountChanges", [
        { month: "2027-04", amount: 950 },
        { month: "2028-04", amount: 990.5 },
      ]),
    ).toBe("£950 from April 2027, £990.50 from April 2028");
    expect(shownValue("amountChanges", [])).toBe(OFFLINE_EDITS.none);
    expect(shownValue("dueMonths", [3, 9])).toBe("March, September");
  });
});

/** A clash on the pay answers, as the box lists it. */
const pay = (body: QueuedEdit["body"], theirs: QueuedEdit["body"]) =>
  clashFields(edit({ body, check: { reason: "clash", theirs, version: null } }));

describe("clashFields", () => {
  it("lists only the clashing fields, each with this phone's value and the saved one", () => {
    const fields = clashFields(
      edit({
        body: { amount: 40, name: "Gym" },
        check: { reason: "clash", theirs: { amount: 38 }, version: "v2" },
      }),
    );
    expect(fields).toEqual([{ label: "Amount", mine: "£40.00", theirs: "£38.00", money: true }]);
  });

  it("leaves out when new pay began, which goes with the pay", () => {
    const fields = pay(
      { annualSalary: 45_000, payPaidFrom: "2026-10", payCorrection: false },
      { annualSalary: 50_000, payPaidFrom: null, payCorrection: null },
    );
    expect(fields.map((field) => field.label)).toEqual(["Yearly salary before tax"]);
  });

  it("draws money as the mask while amounts are hidden, and other fields as they are", () => {
    const fields = clashFields(
      edit({
        body: { amount: 40, name: "Pool" },
        check: { reason: "clash", theirs: { amount: 38, name: "Swim" }, version: null },
      }),
      true,
    );
    expect(fields.map((f) => [f.mine, f.theirs])).toEqual([
      [HIDE_AMOUNTS.mask, HIDE_AMOUNTS.mask],
      ["Pool", "Swim"],
    ]);
  });

  it("shows how often pay arrives once, in the form's words, whichever half clashes", () => {
    const label = "How often you are paid";
    expect(
      pay(
        { payFrequency: "four-weekly", paidTwiceAMonth: false },
        { payFrequency: "monthly", paidTwiceAMonth: true },
      ),
    ).toEqual([{ label, mine: "Every 4 weeks", theirs: "Twice a month", money: false }]);
    // Only the second half differs: monthly here, twice a month there.
    expect(
      pay({ payFrequency: "monthly", paidTwiceAMonth: false }, { paidTwiceAMonth: true }),
    ).toEqual([{ label, mine: "Every month", theirs: "Twice a month", money: false }]);
  });

  it("names the accounts of a tax pot choice, never their ids", () => {
    const names = new Map([["acc-1", "Savings pot"]]);
    const chosen = (mine: string | null, theirs: string | null) =>
      clashFields(
        edit({
          body: { taxPotAccountId: mine },
          check: { reason: "clash", theirs: { taxPotAccountId: theirs }, version: null },
        }),
        false,
        (id) => names.get(id) ?? null,
      );
    const label = "Account to count as your tax pot";
    expect(chosen("acc-1", "acc-2")).toEqual([
      { label, mine: "Savings pot", theirs: OFFLINE_EDITS.accountNotListed, money: false },
    ]);
    expect(chosen("acc-1", null)[0]?.theirs).toBe(OFFLINE_EDITS.none);
  });

  it("is empty for any other check", () => {
    expect(clashFields(edit({ check: { reason: "gone" } }))).toEqual([]);
  });
});

describe("changeName", () => {
  it("prefers the changed name, then the row's, then a plain fallback per kind", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.budgetEntries(), [{ id: "b1", name: "Gym" }]);
    expect(changeName(queryClient, edit({ body: { name: "Pool" } }))).toBe("Pool");
    expect(changeName(queryClient, edit({}))).toBe("Gym");
    expect(changeName(queryClient, edit({ target: "b9" }))).toBe(OFFLINE_EDITS.thisEntry);
    expect(changeName(queryClient, edit({ kind: "account.update", target: "a1" }))).toBe(
      OFFLINE_EDITS.thisAccount,
    );
  });
});

describe("pay, profile, retirement plan and work log fields (11 December 2026)", () => {
  it("shows each in its form's words: money, rates, choices, plans, a group and a count", () => {
    expect(shownValue("annualSalary", 42_000)).toBe("£42,000.00");
    expect(shownValue("pensionPercent", 5)).toBe("5.00%");
    // Saved as a fraction: 0.025 x 100 = 2.50%.
    expect(shownValue("inflationRate", 0.025)).toBe("2.50%");
    expect(shownValue("taxRegion", "SCOTLAND")).toBe("Scotland");
    expect(shownValue("employmentType", "self-employed")).toBe("Self-employed");
    expect(shownValue("studentLoanPlans", ["PLAN_1", "POSTGRAD"])).toBe(
      "Plan 1 and Postgraduate loan",
    );
    expect(shownValue("studentLoanPlans", [])).toBe(OFFLINE_EDITS.none);
    // 0.02, 0.04 and 0.06, each x 100.
    expect(shownValue("growthRates", { lower: 0.02, middle: 0.04, higher: 0.06 })).toBe(
      "2.00%, 4.00%, 6.00%",
    );
    expect(shownValue("target", { kind: "typed", yearlyAmount: 24_000 })).toBe("£24,000");
    expect(shownValue("target", { kind: "budget", lineSettings: [] })).toBe(
      OFFLINE_EDITS.targetFromBudget,
    );
    expect(shownValue("excludedAccountIds", ["a", "b"])).toBe("2 accounts");
    expect(shownValue("excludedAccountIds", ["a"])).toBe("1 account");
    expect(shownValue("spendingSteps", [{ fromAge: 75, yearlyAmount: 20_000 }])).toBe(
      "£20,000 from age 75",
    );
    expect(shownValue("spendingSteps", [])).toBe(OFFLINE_EDITS.none);
    expect(
      shownValue("finalSalaryPensions", [
        { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
        { fromAge: 66, yearlyAmount: 2000, risesWithPrices: false, paidFromSalary: false },
      ]),
    ).toBe(
      "£10,000 from age 65 (goes up with prices, paid into from salary), £2,000 from age 66 (stays the same)",
    );
    expect(shownValue("somethingNew", { a: 1 })).toBe(OFFLINE_EDITS.otherValue);
    expect(shownValue("hourlyRate", 80)).toBe("£80.00");
    expect(shownValue("payDayAmount", 520)).toBe("£520.00");
    expect(shownValue("payFrequency", "fortnightly")).toBe("Every 2 weeks");
    expect(shownValue("payBasis", "hourly")).toBe("Hourly rate");
    expect(shownValue("date", "2026-12-11")).toBe("11 Dec 2026");
  });

  it("names the profile, the plan and a work log entry by what they are", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.workLogs(), [{ id: "w1", description: "Design review" }]);
    expect(changeName(queryClient, edit({ kind: "profile.update", target: "profile" }))).toBe(
      OFFLINE_EDITS.thisProfile,
    );
    expect(
      changeName(queryClient, edit({ kind: "retirementPlan.update", target: "retirement-plan" })),
    ).toBe(OFFLINE_EDITS.thisPlan);
    expect(changeName(queryClient, edit({ kind: "workLog.update", target: "w1" }))).toBe(
      "Design review",
    );
    expect(changeName(queryClient, edit({ kind: "workLog.update", target: "w9" }))).toBe(
      OFFLINE_EDITS.thisWorkLog,
    );
  });
});

describe("changesToCheck", () => {
  it("skips edits that need nothing and gives each reason its message and choices", () => {
    const choose = jest.fn();
    const items = changesToCheck(
      [
        edit({ id: "plain" }),
        edit({ id: "c", check: { reason: "clash", theirs: { amount: 38 }, version: null } }),
        edit({ id: "m", kind: "budget.add", check: { reason: "maybeSaved" } }),
        edit({ id: "g", check: { reason: "gone" } }),
        edit({ id: "r", check: { reason: "refused", kind: "client" } }),
        edit({ id: "u", check: { reason: "unmatched" } }),
      ],
      () => "Gym",
      choose,
    );
    expect(items.map((item) => [item.id, item.message, item.actions.map((a) => a.label)])).toEqual([
      ["c", OFFLINE_EDITS.clash("Gym"), [OFFLINE_EDITS.keepMine, OFFLINE_EDITS.keepTheirs]],
      ["m", OFFLINE_EDITS.maybeSaved("Gym"), [OFFLINE_EDITS.alreadyThere, OFFLINE_EDITS.addAgain]],
      ["g", OFFLINE_EDITS.gone("Gym"), [OFFLINE_EDITS.discard]],
      ["r", OFFLINE_EDITS.refused("Gym"), [OFFLINE_EDITS.discard]],
      ["u", OFFLINE_EDITS.unmatched("Gym"), [OFFLINE_EDITS.discard]],
    ]);
    // Each choice resolves its own edit the right way: "Keep this phone's" sends mine, "It is
    // there already" drops the add, "It is not there" sends it again.
    items[0]?.actions[0]?.onPress();
    items[1]?.actions[0]?.onPress();
    items[1]?.actions[1]?.onPress();
    items[2]?.actions[0]?.onPress();
    items[4]?.actions[0]?.onPress();
    expect(choose.mock.calls).toEqual([
      ["c", "mine"],
      ["m", "theirs"],
      ["m", "mine"],
      ["g", "theirs"],
      ["u", "theirs"],
    ]);
  });
});

describe("monthly check-ins (11 December 2026)", () => {
  const CURRENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const CARD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const checkIn = (over: Partial<QueuedEdit> = {}) =>
    edit({
      kind: "checkIn.save",
      target: "check-in-2026-11",
      body: { [CURRENT]: 1500, [`source:${CURRENT}`]: "manual", [CARD]: -700, checkIn: true },
      check: { reason: "clash", theirs: { [CURRENT]: 1300 }, version: null },
      ...over,
    });

  it("names an earlier month's balances as balances, as they are no check-in", () => {
    const earlier = checkIn({ target: "check-in-2026-08", body: { [CURRENT]: 1500 } });
    expect(changeName(new QueryClient(), earlier)).toBe("your August 2026 balances");
    const finish = checkIn({ body: { complete: true } });
    expect(changeName(new QueryClient(), finish)).toBe("your November 2026 check-in");
  });

  it("names the change by its month, mid-sentence and lower case", () => {
    const queryClient = new QueryClient();
    expect(changeName(queryClient, checkIn())).toBe("your November 2026 check-in");
    const [item] = changesToCheck([checkIn()], (e) => changeName(queryClient, e), jest.fn());
    expect(item?.message).toBe(
      "Another device also saved a change to your November 2026 check-in. Choose which to keep.",
    );
  });

  it("lists each clashing account by its name with both balances in pounds and pence", () => {
    const names = new Map([[CURRENT, "Current account"]]);
    const fields = clashFields(checkIn(), false, (id) => names.get(id) ?? null);
    expect(fields).toEqual([
      { label: "Current account", mine: "£1,500.00", theirs: "£1,300.00", money: true },
    ]);
    // An account this phone has no name for reads as its balance.
    expect(clashFields(checkIn())[0]?.label).toBe("Balance");
  });

  it("shows a card's figures as the check-in asks for them: what is owed, as a positive amount", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: CURRENT, name: "Current account", type: "Current" },
      { id: CARD, name: "Card", type: "Credit Card" },
    ]);
    const clash = checkIn({
      body: { [CURRENT]: -50, [CARD]: -700 },
      check: { reason: "clash", theirs: { [CURRENT]: -20, [CARD]: -650 }, version: null },
    });
    const [item] = changesToCheck(
      [clash],
      () => "x",
      jest.fn(),
      false,
      (id) => accountName(queryClient, id),
      (id) => accountAsksOwed(queryClient, id),
    );
    // The card is owed: £700.00, not -£700.00. An overdrawn current account keeps its minus.
    expect(item?.fields?.map((f) => [f.label, f.mine, f.theirs])).toEqual([
      ["Current account", "-£50.00", "-£20.00"],
      ["Card", "£700.00", "£650.00"],
    ]);
    expect(accountAsksOwed(queryClient, CURRENT)).toBe(false);
    expect(accountAsksOwed(queryClient, "unknown")).toBe(false);
  });

  it("shows a student loan as the amount owed, as the check-in asks for it", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: CARD, name: "Student loan", type: "Student Loan" },
    ]);
    expect(accountAsksOwed(queryClient, CARD)).toBe(true);
  });

  it("draws both balances as the mask while amounts are hidden", () => {
    const fields = clashFields(checkIn(), true);
    expect(fields.map((f) => [f.mine, f.theirs])).toEqual([[HIDE_AMOUNTS.mask, HIDE_AMOUNTS.mask]]);
  });

  it("reads an account's name from the accounts this phone holds", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.accounts(), [{ id: CURRENT, name: " Current account " }]);
    expect(accountName(queryClient, CURRENT)).toBe("Current account");
    expect(accountName(queryClient, CARD)).toBeNull();
  });

  it("passes the account's name through to the box's items", () => {
    const [item] = changesToCheck(
      [checkIn()],
      () => "x",
      jest.fn(),
      false,
      () => "Current account",
    );
    expect(item?.fields?.[0]?.label).toBe("Current account");
  });
});

describe("a cost kept for a Split costs group", () => {
  it("is named by what it was for, and a group that is gone is said to be what is gone", () => {
    const kept = keptCostEdit({ check: { reason: "gone" } });
    const name = changeName(new QueryClient(), kept);
    expect(name).toBe("Tram");
    expect(changesToCheck([kept], () => name, jest.fn()).map((c) => c.message)).toEqual([
      "Flump could not add Tram, because its group was deleted or you have left it.",
    ]);
  });
});

/** What the box says for a cost with each kind of check. */
const costMessages = (hidden: boolean) =>
  changesToCheck(
    [
      keptCostEdit({ check: { reason: "maybeSaved" } }),
      keptCostEdit({ check: { reason: "gone" } }),
      keptCostEdit({ check: { reason: "refused", kind: "client" } }),
    ],
    () => "Tram",
    jest.fn(),
    hidden,
  ).map((item) => item.message);

describe("a cost for a Split costs group (22 December 2026)", () => {
  it("has its own words, and once refused says how much it was, unless amounts are hidden", () => {
    expect(costMessages(false)).toEqual([
      OFFLINE_EDITS.costMaybeAdded("Tram"),
      OFFLINE_EDITS.groupGone("Tram"),
      OFFLINE_EDITS.costRefused("Tram", "£12.00"),
    ]);
    expect(costMessages(true)[2]).not.toContain("12");
  });
});

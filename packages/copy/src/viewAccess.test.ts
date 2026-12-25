import type { ViewAccessDto, ViewAccessFiguresDto } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { UNVERIFIED_NOTICE } from "./estimateMissing.js";
import { ratesNoticeSentence } from "./home.js";
import {
  accessEnds,
  accessName,
  accessState,
  askForMore,
  changeLabel,
  figuresNote,
  lastDay,
  leaveDescription,
  leaveLabel,
  leaveTitle,
  leftMessage,
  lookedLine,
  lookLabel,
  monthsLabel,
  seesList,
  stoppedMessage,
  stopLabel,
  taxYearTick,
  VIEW_ACCESS_FORM,
  VIEW_ACCESS_LINK,
  VIEW_ACCESS_PART,
  VIEW_ACCESS_SETTINGS,
  VIEW_JOIN,
  VIEW_JOIN_PROBLEM,
  VIEWED,
  viewedOn,
  viewedFigures,
  viewedIsRounded,
  viewedRatesNotice,
  viewedSections,
  viewedTaxYears,
  viewedTitle,
} from "./viewAccess.js";

const ACCESS: ViewAccessDto = {
  id: "access-1",
  email: "sam@example.com",
  kind: "accountant",
  parts: ["budget", "pay"],
  taxYears: ["2025/26", "2026/27"],
  status: "open",
  givenAt: "2026-12-25T12:00:00.000Z",
  endsOn: "2027-03-25",
  linkExpiresAt: null,
  firstLookedOn: null,
  lastLookedOn: null,
  endedOn: null,
};
const access = (more: Partial<ViewAccessDto>): ViewAccessDto => ({ ...ACCESS, ...more });

const NOTHING: ViewAccessFiguresDto = {
  accounts: null,
  budget: null,
  pay: null,
  taxYears: [],
  ratesNotice: null,
};
const figures = (more: Partial<ViewAccessFiguresDto>): ViewAccessFiguresDto => ({
  ...NOTHING,
  ...more,
});
const row = (name: string, amount: number | null, more = {}) => ({
  name,
  amount,
  sharePercent: null,
  belowZero: false,
  ...more,
});
type Accounts = NonNullable<ViewAccessFiguresDto["accounts"]>;
type Budget = NonNullable<ViewAccessFiguresDto["budget"]>;
type Pay = NonNullable<ViewAccessFiguresDto["pay"]>;
const ACCOUNTS: Accounts = {
  netWorth: 4800,
  countsPensions: true,
  homeValueMissing: false,
  own: { rows: [row("Rainy day pot", 6000)], total: 6000, notCounted: [] },
  owe: { rows: [row("Blue card", 1200)], total: 1200, notCounted: [] },
};
const BUDGET: Budget = {
  month: { kind: "leftOver", figure: 1400, leavesOut: null },
  breathingRoomMonths: null,
  moneyIn: { rows: [row("Wages", 3000)], total: 3000 },
  moneyOut: { rows: [row("Rent", 1600)], total: 1600 },
  moneyOutHasSavings: false,
};
const DEDUCTIONS = { incomeTax: 900, nationalInsurance: 250, pension: 250, studentLoan: 0 };
const PAY: Pay = {
  salary: 60_000,
  takeHomeMonthly: 3600,
  deductions: DEDUCTIONS,
  pensionMonthly: 400,
};
const ALEX = { name: "Alex", currency: "GBP" };
const NOBODY = { name: null, currency: "GBP" };

describe("what the giver reads", () => {
  it("says beside the budget tick what else a budget shows", () => {
    expect(VIEW_ACCESS_PART.budget.hint).toContain("your take-home pay");
    expect(VIEW_ACCESS_PART.budget.hint).toContain("a mortgage payment");
    expect(VIEW_ACCESS_PART.budget.hint).toContain("paid into or off an account");
  });

  it("warns before access is given", () => {
    expect(VIEW_ACCESS_FORM.safety[0]).toBe(
      "Flump does not check who this person is. No one from Flump will ever ask you for access. Give it only to someone you know and trust.",
    );
    expect(VIEW_ACCESS_FORM.safety.join(" ")).toContain("cannot change anything");
    expect(VIEW_ACCESS_FORM.safety.join(" ")).toContain("keep a copy");
    expect(VIEW_ACCESS_FORM.taxHint).toContain("names of any clients");
  });

  it("says what an estimated tax bill needs, in a year with rent too", () => {
    expect(VIEW_ACCESS_FORM.taxHint).toContain(
      "They see an estimated tax bill only if you tick your pay too. If the year has rent in it, you must also tick what you own and what you owe.",
    );
  });

  it("speaks of view-only access alone when nobody has it", () => {
    // Somebody in a household, or an AI connection, may still see the figures.
    expect(VIEW_ACCESS_SETTINGS.nobody).toBe("Nobody has view-only access to your finances.");
  });

  it("counts the access that has ended on the phone's control", () => {
    expect(VIEW_ACCESS_SETTINGS.showEnded(2)).toBe("Show access that has ended (2)");
  });

  it("lists what an access shows in the order of the ticks, newest tax year first", () => {
    expect(seesList(ACCESS)).toEqual([
      "Your pay and pension payments",
      "Your budget",
      taxYearTick("2026/27"),
      taxYearTick("2025/26"),
    ]);
    expect(seesList({ parts: [], taxYears: [] })).toEqual([]);
  });

  it("names each end with its last day", () => {
    expect(([1, 3, 12] as const).map(monthsLabel)).toEqual([
      "In 1 month",
      "In 3 months",
      "In 12 months",
    ]);
    expect(lastDay("2027-03-25")).toBe("The last day is 25 March 2027");
  });

  it("says how long the link works and who for", () => {
    expect(VIEW_ACCESS_LINK.works("sam@example.com", "2027-01-01T12:00:00.000Z")).toBe(
      "It works for 7 days, until 1 January 2027, and only for sam@example.com.",
    );
  });

  it("says until when, or that the link is waiting, or when it ended", () => {
    expect(accessState(ACCESS)).toBe("They can look until 25 March 2027");
    expect(accessState(access({ linkExpiresAt: "2027-01-01T12:00:00.000Z" }))).toBe(
      "Waiting for them to open the link, which works until 1 January 2027. Access ends on 25 March 2027.",
    );
    expect(accessState(access({ status: "ended", endedOn: "2027-02-03" }))).toBe(
      "Ended on 3 February 2027",
    );
    expect(accessState(access({ status: "ended" }))).toBe("Ended on 25 March 2027");
  });

  it("gives the days somebody looked", () => {
    expect(lookedLine(ACCESS)).toBe("They have not looked yet.");
    expect(lookedLine({ ...ACCESS, status: "ended" })).toBe("They never looked.");
    expect(lookedLine({ ...ACCESS, firstLookedOn: "2027-01-02", lastLookedOn: "2027-01-02" })).toBe(
      "They looked on 2 January 2027.",
    );
    expect(lookedLine({ ...ACCESS, firstLookedOn: "2027-01-02", lastLookedOn: "2027-02-05" })).toBe(
      "They first looked on 2 January 2027 and last looked on 5 February 2027.",
    );
  });

  it("names whose access a button is about, also when the address was removed", () => {
    expect(accessName(ACCESS)).toBe("sam@example.com");
    expect(stopLabel(ACCESS)).toBe("Stop access for sam@example.com");
    expect(changeLabel(ACCESS)).toBe("Change access for sam@example.com");
    const removed = access({ email: null });
    expect(accessName(removed)).toBe("Email address removed");
    expect(stopLabel(removed)).toBe("Stop access for this person");
    expect(changeLabel(removed)).toBe("Change access for this person");
  });

  it("says that access has stopped", () => {
    expect(stoppedMessage(ACCESS)).toBe(
      "Access for sam@example.com has stopped. They can no longer look.",
    );
    expect(stoppedMessage(access({ status: "waiting", email: null }))).toBe(
      "Access for this person has stopped. The link no longer works.",
    );
  });
});

describe("what the viewer reads", () => {
  it("says what the giver can see and what the figures are", () => {
    const words = VIEW_JOIN.know.join(" ");
    expect(words).toContain("the first and last day you looked");
    expect(words).toContain("Flump's estimates, so check any figure you rely on");
    expect(words).toContain("No figure is advice.");
    expect(VIEW_JOIN.signedInAs("sam@example.com")).toBe("You are signed in as sam@example.com.");
    expect(VIEW_JOIN.remove("help@example.com")).toContain("email help@example.com");
  });

  it("never says which address a link was made for, or why somebody can no longer look", () => {
    expect(VIEW_JOIN_PROBLEM.wrongEmail.description).not.toContain("@");
    expect(`${VIEWED.goneTitle} ${VIEWED.gone}`).not.toMatch(/ended|stopped|expired|removed/);
  });

  it("names the person, or does without a name", () => {
    expect(viewedTitle("Alex")).toBe("Alex");
    expect(viewedTitle(null)).toBe("Shared finances");
    expect(accessEnds("2027-03-25")).toBe("Access ends on 25 March 2027");
    expect(viewedOn("2026-12-25")).toBe("Figures on 25 December 2026");
    expect(leftMessage("Alex")).toBe("You no longer see Alex's finances.");
    expect(leftMessage(null)).toBe("You no longer see this person's finances.");
    expect(lookLabel("Alex")).toBe("Look at Alex's finances");
    expect(leaveLabel(null)).toBe("Stop looking at this person's finances");
    expect(leaveTitle("Alex")).toBe("Stop looking at Alex's finances?");
    expect(leaveDescription("Alex")).toContain("a new link from Alex");
    expect(askForMore("Alex")).toBe("Ask Alex if you need more.");
    expect(figuresNote(null)).toContain("what this person entered");
  });
});

const keysWith = (breathingRoomMonths: number | null) =>
  viewedFigures(figures({ budget: { ...BUDGET, breathingRoomMonths } }), ALEX).map(
    ({ key }) => key,
  );

const estimate = (
  more: Partial<NonNullable<ViewAccessFiguresDto["taxYears"][number]["estimate"]>>,
) =>
  viewedTaxYears(
    {
      taxYears: [
        {
          taxYear: "2026/27",
          records: [],
          totals: [],
          estimate: {
            bill: null,
            billDue: "2028-01-31",
            missing: [],
            notice: null,
            ratesNotice: null,
            ...more,
          },
        },
      ],
    },
    NOBODY,
  )[0]?.sections[0];

describe("the figures in words", () => {
  it("shows nothing for parts that were not sent", () => {
    expect(viewedSections(NOTHING, ALEX)).toEqual([]);
    expect(viewedFigures(NOTHING, ALEX)).toEqual([]);
    expect(viewedTaxYears(NOTHING, ALEX)).toEqual([]);
  });

  it("shows pay with what is taken off it, and leaves out a student loan nobody has", () => {
    const [pay, pension] = viewedSections(figures({ pay: PAY }), ALEX);
    expect(pay?.lines.map(({ name, amount }) => [name, amount])).toEqual([
      ["Salary a year before tax", "£60,000"],
      ["Income Tax taken off each month", "£900"],
      ["National Insurance taken off each month", "£250"],
      ["Pension payment taken off each month", "£250"],
    ]);
    expect(pay?.total?.amount).toBe("£3,600");
    expect(pay?.notes).toEqual(["The monthly amounts are Flump's estimates."]);
    expect(pension?.lines[0]?.amount).toBe("£400");
    const loan = { ...PAY, deductions: { ...DEDUCTIONS, studentLoan: 120 } };
    expect(viewedSections(figures({ pay: loan }), ALEX)[0]?.lines).toHaveLength(5);
  });

  it("never shows an unknown figure as nothing", () => {
    const pay = { salary: null, takeHomeMonthly: null, deductions: null, pensionMonthly: null };
    const [first, second] = viewedSections(figures({ pay }), ALEX);
    expect([first?.lines[0]?.amount, first?.total?.amount, second?.lines[0]?.amount]).toEqual([
      "Not set",
      "Not set",
      "Not set",
    ]);
    expect(first?.notes).toEqual([]);
    const accounts = { ...ACCOUNTS, netWorth: null, homeValueMissing: true };
    expect(viewedFigures(figures({ accounts }), ALEX)[0]).toMatchObject({
      value: "Not set",
      isAmount: false,
      hint: "A mortgaged property is not counted, because its value is not saved.",
    });
  });

  it("shows what is owned and owed, with a share and what net worth leaves out", () => {
    const accounts: Accounts = {
      ...ACCOUNTS,
      own: {
        rows: [row("Flat", 100_000, { sharePercent: 50 })],
        total: 100_000,
        notCounted: [row("Work pension", 21_000)],
      },
      owe: { rows: [], total: 0, notCounted: [] },
    };
    const [own, owe] = viewedSections(figures({ accounts }), ALEX);
    expect(own?.title).toBe("What Alex owns");
    expect(own?.lines[0]).toMatchObject({ note: "Alex's 50% share", amount: "£100,000" });
    expect(own?.apart?.lines[0]?.name).toBe("Work pension");
    expect(owe).toMatchObject({ lines: [], total: null, empty: "Nothing is saved here." });
    expect(viewedSections(figures({ accounts }), NOBODY)[0]?.lines[0]?.note).toBe(
      "This person's 50% share",
    );
    const overdrawn = {
      ...ACCOUNTS,
      owe: { ...ACCOUNTS.owe, rows: [row("Current account", 50, { belowZero: true })] },
    };
    expect(viewedSections(figures({ accounts: overdrawn }), ALEX)[1]?.lines[0]?.name).toBe(
      "Current account (below zero)",
    );
  });

  it("shows money in and out, and says when savings are in it", () => {
    const [moneyIn, moneyOut] = viewedSections(
      figures({ budget: { ...BUDGET, moneyOutHasSavings: true } }),
      ALEX,
    );
    expect(moneyIn?.total).toMatchObject({ amount: "£3,000", note: null });
    expect(moneyOut?.total?.note).toBe("Money put into savings is counted here.");
    const none = { ...BUDGET, moneyIn: { rows: [], total: 0 } };
    expect(viewedSections(figures({ budget: none }), ALEX)[0]).toMatchObject({
      total: null,
      empty: "Nothing is saved here.",
    });
  });

  it("puts each kind of month into words", () => {
    const month = (value: Budget["month"]) =>
      viewedFigures(figures({ budget: { ...BUDGET, month: value } }), ALEX)[0];
    expect(month(BUDGET.month)).toMatchObject({ label: "Left over each month", value: "£1,400" });
    expect(month({ kind: "short", figure: 40, leavesOut: null })?.label).toBe("Short each month");
    expect(month({ kind: "incomeOnly", figure: 3000, leavesOut: null })).toMatchObject({
      value: "Not set",
      hint: "No spending is saved, so this is not known.",
    });
    expect(month({ kind: "unset" })?.isAmount).toBe(false);
    expect(month({ kind: "refused", notice: "Not worked out." })?.hint).toBe("Not worked out.");
  });

  it("shows breathing room only when it was sent", () => {
    expect(keysWith(null)).toEqual(["month"]);
    expect(keysWith(4.2)).toEqual(["month", "breathingRoom"]);
  });

  it("uses the giver's own currency", () => {
    expect(
      viewedFigures(figures({ accounts: ACCOUNTS }), { name: "Alex", currency: "EUR" })[0]?.value,
    ).toBe("€4,800");
  });

  it("groups tax records under their source, to the penny, with the total that was sent", () => {
    const record = { type: "expense" as const, name: "Boiler", amount: 99.8 };
    const [year] = viewedTaxYears(
      {
        taxYears: [
          {
            taxYear: "2026/27",
            records: [
              { ...record, group: "rental", kind: "cost", category: "repairs_maintenance" },
              { ...record, group: "rental", kind: "broughtForward", category: "unheard_of" },
              { ...record, group: "pension", kind: "pension", category: "personal_pension" },
              { ...record, group: "paye", kind: "income", category: "paye_income" },
            ],
            totals: [
              { group: "paye", kind: "income", total: 1 },
              { group: "rental", kind: "cost", total: 250.05 },
              { group: "rental", kind: "broughtForward", total: 900 },
              { group: "pension", kind: "pension", total: 80 },
            ],
            estimate: null,
          },
        ],
      },
      ALEX,
    );
    expect(year?.title).toBe("Tax year 2026/27");
    expect(year?.sections.map(({ title, total }) => [title, total?.amount])).toEqual([
      ["Income from a job (PAYE)", "£1.00"],
      ["Rental costs", "£250.05"],
      ["Finance costs from earlier years", "£900.00"],
      ["Payments into Alex's own pension", "£80.00"],
    ]);
    expect(year?.sections[1]?.lines).toHaveLength(1);
    expect(year?.sections[1]?.lines[0]?.amount).toBe("£99.80");
    expect(year?.sections[1]?.lines[0]?.note).not.toBeNull();
    expect(year?.sections[2]?.lines[0]?.note).toBeNull();
    expect(year?.sections[2]?.notes).toEqual([
      "These are not counted in this year's rental costs.",
    ]);
  });

  it("gives the estimate its warning, or says why there is none", () => {
    expect(estimate({ bill: 1234 })).toMatchObject({
      lines: [{ amount: "£1,234", note: "Due by 31 January 2028" }],
      notes: [UNVERIFIED_NOTICE],
    });
    const provisional = {
      calendarYear: "2027/28",
      ratesYear: "2027/28",
      isFallback: false,
      kind: "provisional",
    } as const;
    expect(estimate({ bill: 1234, ratesNotice: provisional })?.notes).toEqual([
      UNVERIFIED_NOTICE,
      ratesNoticeSentence(provisional),
    ]);
    expect(estimate({ missing: ["annualSalary"] })?.notes[0]).toBe(
      "This person has not saved a salary, so there is no estimate.",
    );
    expect(estimate({ missing: ["selfEmploymentRecords"] })?.notes[0]).toContain("not saved");
    expect(estimate({})?.notes[0]).toContain("no income outside PAYE");
    expect(estimate({})?.lines[0]?.amount).toBe("Not set");
    expect(estimate({ notice: "Not worked out." })?.notes[0]).toBe("Not worked out.");
  });

  it("says when amounts are rounded, and names rates that are not confirmed", () => {
    expect(viewedIsRounded(figures({ accounts: ACCOUNTS, budget: BUDGET }))).toBe(false);
    const pence = { ...BUDGET, moneyIn: { rows: [row("Wages", 3000.5)], total: 3000.5 } };
    expect(viewedIsRounded(figures({ budget: pence }))).toBe(true);
    expect(viewedRatesNotice(NOTHING)).toBeNull();
  });
});

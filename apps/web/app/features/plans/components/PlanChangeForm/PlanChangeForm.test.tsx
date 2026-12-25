import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { PLAN_FORM, PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import {
  PLAN_FORM_PROBLEM,
  PLAN_HAVE_CHILD,
  PLAN_MOVE_HOME,
  PLAN_NEW_PAY,
} from "@flump/copy/planAChangeForms";
import {
  emptyPlanDraft,
  PLAN_STARTERS,
  planDraftOf,
  planFormChanges,
  planPay,
} from "@flump/finance-engine/plans";
import type {
  PayPage,
  PlanChange,
  PlanStarter,
  PlanStarterDraft,
  YearPlanFacts,
} from "@flump/finance-engine/plans";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { planBasisFrom } from "../../planBasis";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  GYM,
  PAY,
  PLAN_ROWS,
  RENT,
  RENT_CHANGE,
} from "../../plans.fixtures";
import { PlanChangeForm } from "./PlanChangeForm";

const { facts, pay } = planBasisFrom({
  ...PLAN_ROWS,
  userProfile: {
    annualSalary: 36_000,
    employmentType: "employed",
    isSalarySacrifice: false,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 0,
  },
  budgetEntries: BUDGET_ROWS.map((row) => (row.id === GYM ? { ...row, frequency: "annual" } : row)),
});

interface Watch {
  onSubmit: () => void;
  onLatest: (draft: PlanStarterDraft) => void;
  hasRoom?: boolean;
  editing?: PlanChange | null;
  facts?: YearPlanFacts;
  pay?: PayPage;
}
const TypedForm: FC<Watch & { start: PlanStarterDraft }> = ({ start, onLatest, ...props }) => {
  const [draft, setDraft] = useState(start);
  return (
    <PlanChangeForm
      hasRoom
      categories={["housing", "bills", "expenses", "children"]}
      draft={draft}
      facts={facts}
      accounts={PLAN_ROWS.accounts}
      hasNotice={false}
      nextYear={null}
      tried={null}
      pay={pay}
      editing={null}
      onCancel={vi.fn()}
      {...props}
      onDraft={(next) => {
        onLatest(next);
        setDraft(next);
      }}
    />
  );
};
const open = (
  start: PlanStarter | PlanStarterDraft,
  over: Pick<Watch, "hasRoom" | "editing" | "facts" | "pay"> = {},
) => {
  const onSubmit = vi.fn();
  let latest = typeof start === "string" ? emptyPlanDraft(start, over.pay ?? pay) : start;
  render(
    <TypedForm
      {...over}
      start={latest}
      onLatest={(draft) => {
        latest = draft;
      }}
      onSubmit={onSubmit}
    />,
  );
  return {
    user: userEvent.setup(),
    onSubmit,
    changes: () =>
      planFormChanges(latest, {
        editing: over.editing ?? null,
        thisMonth: facts.thisMonth,
        newId: () => "id",
        words: PLAN_LINE_WORDS,
      }),
  };
};
const pick = (name: RegExp | string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const type = (name: RegExp | string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const press = (name: string) => screen.getByRole("button", { name });

const cellsOf = (name: string) =>
  within(screen.getByRole("row", { name: new RegExp(`^${name}`) }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

describe("<PlanChangeForm />", () => {
  it.each(PLAN_STARTERS)("%s starts with every amount and month empty", (starter) => {
    open(starter);
    const values = screen.queryAllByRole<HTMLInputElement>("textbox").map((box) => box.value);
    expect(values.filter((value) => value !== "")).toEqual([]);
    const months = screen.queryAllByRole<HTMLSelectElement>("combobox", { name: /month|^From/i });
    expect(months.filter((month) => month.value !== "")).toEqual([]);
    const choices = [
      ...screen.queryAllByRole<HTMLInputElement>("radio", {
        name: /In one go|Some now|New hours|New pay|Rent|Buy/,
      }),
      ...screen.queryAllByRole<HTMLInputElement>("checkbox"),
    ];
    expect(choices.filter((choice) => choice.checked)).toEqual([]);
  });

  it("says what is missing only once it is sent, and moves to the first", async () => {
    const { user, onSubmit } = open("bigCost");
    expect(screen.queryByText(PLAN_FORM_PROBLEM.name)).toBeNull();
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.name)).toBeDefined();
    expect(screen.getByText(PLAN_FORM_PROBLEM.from)).toBeDefined();
    expect(screen.getByText(PLAN_FORM_PROBLEM.way)).toBeDefined();
    expect(document.activeElement).toBe(type(/What is it for/));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for a big cost both ways, in one go first, and adds up what was typed", async () => {
    const { user, onSubmit, changes } = open("bigCost");
    expect(
      within(screen.getByRole("group", { name: PLAN_FORM.way }))
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("value")),
    ).toEqual(["once", "monthly"]);
    await user.type(type(/What is it for/), "Car");
    await user.selectOptions(pick(/Month you would pay/), "2027-04");
    await user.click(screen.getByRole("radio", { name: PLAN_FORM.wayMonthly }));
    await user.type(type(/Amount now/), "1000");
    await user.type(type(/Each month after that/), "150");
    expect(screen.queryByTestId("plan-total-paid")).toBeNull();
    await user.type(type(/Number of monthly payments/), "12");
    // 1,000 + 12 x 150 = 2,800
    expect(screen.getByTestId("plan-total-paid").textContent).toContain("Total paid: £2,800");
    await user.click(press("Add to plan"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(changes()).toMatchObject([
      { name: "Car first payment", amount: 1000, startMonth: "2027-04", endMonth: "2027-04" },
      { name: "Car monthly payments", amount: 150, startMonth: "2027-05", endMonth: "2028-04" },
    ]);
  });

  it("clears the amounts when the way to pay changes, as they mean something else", async () => {
    const { user } = open("bigCost");
    await user.click(screen.getByRole("radio", { name: PLAN_FORM.wayOnce }));
    await user.type(type(/^Cost/), "4000");
    await user.click(screen.getByRole("radio", { name: PLAN_FORM.wayMonthly }));
    expect(type(/Amount now/).value).toBe("");
  });

  it.each(["changeLine", "costUp"] as const)(
    "%s asks how often, except of a cost paid once",
    async (starter) => {
      const lines = facts.lines.map((line) => ({ ...line, oneOff: line.name === "Gym" }));
      const { user } = open(starter, { facts: { ...facts, lines } });
      const line = screen.getAllByRole("combobox")[0];
      await user.selectOptions(line, RENT);
      expect(pick(PLAN_FORM.frequency)).toBeDefined();
      await user.selectOptions(line, GYM);
      expect(screen.queryByRole("combobox", { name: PLAN_FORM.frequency })).toBeNull();
    },
  );

  it("asks for lower pay between two months", async () => {
    const { user, changes } = open("lowerPay");
    expect(
      within(pick(/Which pay/))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Choose a line", "Pay"]);
    await user.selectOptions(pick(/Which pay/), PAY);
    await user.type(type(/Take-home pay each month/), "1200");
    await user.selectOptions(pick(/^From/), "2027-03");
    await user.selectOptions(pick(/^Until/), "2027-08");
    expect(changes()).toMatchObject([
      {
        kind: "amount",
        lineName: "Pay",
        to: { amount: 1200 },
        fromMonth: "2027-03",
        toMonth: "2027-08",
      },
    ]);
  });

  it("asks which money stops, and what would still come in only if any", async () => {
    const { user, changes, onSubmit } = open("incomeStopped");
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.line)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Pay" }));
    await user.click(screen.getByRole("checkbox", { name: "Pay" }));
    await user.selectOptions(pick(/^From/), "2027-03");
    expect(changes()).toMatchObject([{ kind: "stop", lineName: "Pay", toMonth: null }]);
    await user.click(press("Add to plan"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("raises a cost by an amount in the line's own terms, or by a percentage once", async () => {
    const { user, changes } = open("costUp");
    await user.selectOptions(pick(/Which line/), GYM);
    expect(pick(/How often/).value).toBe("annual");
    await user.click(screen.getByRole("radio", { name: "Percentage" }));
    await user.selectOptions(pick(/^From/), "2027-06");
    expect(screen.getByText("It goes up once in June 2027.")).toBeDefined();
    await user.type(type(/Percentage more/), "5");
    expect(changes()).toMatchObject([{ lineName: "Gym", to: { percent: 5 } }]);
  });

  it("adds a line paid once with no end to ask for", async () => {
    const { user, changes } = open("addLine");
    await user.type(type(/^Name/), "Bonus");
    await user.click(screen.getByRole("radio", { name: "Money in" }));
    expect(screen.queryByRole("combobox", { name: "Category" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Essential" })).toBeNull();
    await user.type(type(/^Amount/), "500");
    await user.selectOptions(pick(/How often/), "once");
    expect(screen.queryByRole("combobox", { name: /^Until/ })).toBeNull();
    await user.selectOptions(pick(/^From/), "2027-05");
    expect(changes()).toMatchObject([
      { isIncome: true, category: "income", startMonth: "2027-05", endMonth: "2027-05" },
    ]);
  });

  it("changes a line and stops one", async () => {
    const { user, changes } = open("stopLine");
    await user.selectOptions(pick(/Which line/), RENT);
    await user.selectOptions(pick(/^From/), "2027-05");
    await user.selectOptions(pick(/^Until/), "2027-02");
    expect(changes()).toBeNull();
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.to)).toBeDefined();
    await user.selectOptions(pick(/^Until/), "2027-07");
    expect(changes()).toMatchObject([{ kind: "stop", toMonth: "2027-07" }]);
  });

  it("opens a saved change filled in, with a line that has since gone still named", () => {
    const gone = { ...RENT_CHANGE, line: { entryId: "gone" }, lineName: "Old rent" };
    open(planDraftOf(gone), { editing: gone });
    expect(pick(/Which line/).selectedOptions[0]?.textContent).toBe("Old rent");
    expect(type(/New amount/).value).toBe("1,950");
    expect(press("Update")).toBeDefined();
  });

  it.each<[string, PlanChange]>([
    ["36 monthly payments", { ...CAR_CHANGE, amount: 90, endMonth: "2030-03" }],
    ["a change that started last month", { ...CAR_CHANGE, startMonth: "2026-12", endMonth: null }],
  ])("lets the amount of %s change on its own", async (_name, change) => {
    const { user, onSubmit, changes } = open(planDraftOf(change), { editing: change });
    await user.clear(type(/^Amount/));
    await user.type(type(/^Amount/), "80");
    expect(changes()).toEqual([{ ...change, amount: 80 }]);
    await user.click(press("Update"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(["lowerPay", "incomeStopped"] as const)(
    "%s asks for money in on Budget first when there is none",
    async (starter) => {
      const lines = facts.lines.filter((line) => !line.isIncome);
      const { user } = open(starter, { facts: { ...facts, lines } });
      expect(screen.getByText(PLAN_FORM.noIncomeLines)).toBeDefined();
      await user.click(press("Add to plan"));
      expect(document.activeElement).not.toBe(document.body);
    },
  );

  it("marks a new line Essential as Budget does for its category", async () => {
    const { user, changes } = open("addLine");
    await user.selectOptions(pick(/Category/), "housing");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Essential/ }).checked).toBe(
      true,
    );
    await user.selectOptions(pick(/Category/), "expenses");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Essential/ }).checked).toBe(
      false,
    );
    expect(changes()).toBeNull();
  });

  it("does not add past what a plan can hold, and says so", async () => {
    const { user, onSubmit } = open(planDraftOf(RENT_CHANGE), { hasRoom: false });
    await user.click(press("Add to plan"));
    expect(screen.getByText(/A plan can hold 20 changes/)).toBeDefined();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("works out take-home pay on new hours, with nothing picked at the start", async () => {
    const { user, changes } = open("newPay");
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.newPayBy)).toBeDefined();
    await user.selectOptions(pick(PLAN_FORM.payLine), PAY);
    await user.click(screen.getByRole("radio", { name: PLAN_NEW_PAY.hours }));
    await user.type(type(PLAN_NEW_PAY.hoursNow), "37.5");
    await user.type(type(PLAN_NEW_PAY.hoursNew), "30");
    // 36,000 x 30 / 37.5 = 28,800; a twelfth of each is 3,000 and 2,400.
    expect(cellsOf(PLAN_NEW_PAY.payBeforeTax)).toEqual(["£3,000", "£2,400"]);
    // (36,000 - 12,570) x 28% = 6,560.40, leaving 2,453.30 a month;
    // (28,800 - 12,570) x 28% = 4,544.40, leaving 2,021.30.
    expect(cellsOf(PLAN_NEW_PAY.takeHome)).toEqual(["£2,453", "£2,021"]);
    expect(screen.getByText(/^Unverified estimate\./)).toBeDefined();
    expect(screen.queryByRole("link", { name: "Retirement page" })).toBeNull();
    await user.selectOptions(pick(/^From/), "2027-03");
    expect(changes()).toMatchObject([
      { kind: "amount", to: { amount: 2021, frequency: "monthly" }, fromMonth: "2027-03" },
    ]);
  });

  it("asks for the whole take-home on a joint line, for lower pay and for new pay", async () => {
    const joint = {
      ...facts,
      lines: facts.lines.map((line) =>
        line.id === PAY ? { ...line, ownership: "joint" as const, sharePercent: 50 } : line,
      ),
    };
    const { user, changes } = open("newPay", { facts: joint });
    expect(screen.getByRole("radio", { name: PLAN_NEW_PAY.hours })).toBeDefined();
    await user.selectOptions(pick(PLAN_FORM.payLine), PAY);
    expect(screen.queryByRole("radio", { name: PLAN_NEW_PAY.hours })).toBeNull();
    expect(screen.getByText(PLAN_FORM.jointPayHint)).toBeDefined();
    await user.type(type(PLAN_FORM.lowerPayAmount), "4000");
    await user.selectOptions(pick(/^From/), "2027-03");
    expect(changes()).toMatchObject([{ to: { amount: 4000, frequency: "monthly" } }]);
    cleanup();
    const lower = open("lowerPay", { facts: joint });
    expect(screen.queryByText(PLAN_FORM.jointPayHint)).toBeNull();
    await lower.user.selectOptions(pick(PLAN_FORM.payLine), PAY);
    expect(screen.getByText(PLAN_FORM.jointPayHint)).toBeDefined();
  });

  it("moves to the first answer of a question that was missed", async () => {
    const { user } = open("moveHome");
    await user.selectOptions(pick(PLAN_MOVE_HOME.month), "2027-04");
    await user.click(press("Add to plan"));
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: PLAN_MOVE_HOME.rentWay }),
    );
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.buyWay }));
    await user.type(type(PLAN_MOVE_HOME.price), "300000");
    await user.type(type(PLAN_MOVE_HOME.deposit), "30000");
    for (const [first, answer] of [
      [STAMP_DUTY.englandNi, STAMP_DUTY.englandNi],
      [STAMP_DUTY.yes, STAMP_DUTY.no],
      [PLAN_MOVE_HOME.payByPayment, PLAN_MOVE_HOME.payByRate],
    ]) {
      await user.click(press("Add to plan"));
      expect(document.activeElement).toBe(screen.getByRole("radio", { name: first }));
      await user.click(screen.getByRole("radio", { name: answer }));
    }
  });

  it("moves through a child's questions and says when the changes do not fit", async () => {
    const { user, onSubmit } = open("haveChild", { hasRoom: false });
    await user.click(press("Add to plan"));
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: PLAN_HAVE_CHILD.whoseMine }),
    );
    await user.click(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.whoseNeither }));
    await user.click(press("Add to plan"));
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.yes }));
    await user.click(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.no }));
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.childNothing)).toBeDefined();
    await user.type(type(new RegExp(`^${PLAN_HAVE_CHILD.costs}`)), "500");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.costsMonth), "2027-04");
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_HAVE_CHILD.full)).toBeDefined();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for take-home pay when no salary is saved to work from", async () => {
    const { user, changes } = open("newPay", { pay: planBasisFrom(PLAN_ROWS).pay });
    expect(screen.queryByRole("radio", { name: PLAN_NEW_PAY.hours })).toBeNull();
    await user.selectOptions(pick(PLAN_FORM.payLine), PAY);
    await user.type(type(PLAN_FORM.lowerPayAmount), "1500");
    await user.selectOptions(pick(/^From/), "2027-03");
    expect(changes()).toMatchObject([{ to: { amount: 1500, frequency: "monthly" } }]);
  });

  it("adds up a home to buy: the tax, the payment and what is paid up front", async () => {
    const { user, changes } = open("moveHome");
    await user.selectOptions(pick(PLAN_MOVE_HOME.month), "2027-04");
    expect(screen.queryByLabelText(PLAN_MOVE_HOME.price)).toBeNull();
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.buyWay }));
    await user.click(screen.getByRole("checkbox", { name: "Rent" }));
    await user.type(type(PLAN_MOVE_HOME.price), "300000");
    await user.type(type(PLAN_MOVE_HOME.deposit), "30000");
    await user.click(screen.getByRole("radio", { name: STAMP_DUTY.englandNi }));
    await user.click(press("Add to plan"));
    expect(screen.getByText(PLAN_FORM_PROBLEM.firstTime)).toBeDefined();
    await user.click(screen.getByRole("radio", { name: STAMP_DUTY.no }));
    // 125,000 at 2% and 50,000 at 5% = 5,000.
    expect(screen.getByTestId("plan-move-tax").textContent).toContain("Stamp Duty: £5,000");
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.payByRate }));
    await user.type(type(PLAN_MOVE_HOME.rate), "4.5");
    await user.type(type(PLAN_MOVE_HOME.years), "25");
    // 270,000 x 0.00375 / (1 - 1.00375^-300) = 1,500.75.
    expect(screen.getByTestId("plan-move-payment").textContent).toContain("£1,501 a month");
    expect(screen.getByText(PLAN_MOVE_HOME.workedNotice)).toBeDefined();
    await user.type(type(new RegExp(PLAN_MOVE_HOME.costs)), "3000");
    // 30,000 + 5,000 + 3,000 = 38,000.
    expect(screen.getByTestId("plan-move-up-front").textContent).toContain("£38,000");
    expect(changes()).toMatchObject([
      { kind: "stop", lineName: "Rent", fromMonth: "2027-04" },
      { name: "Home deposit", amount: 30_000 },
      { name: "Stamp Duty", amount: 5000 },
      { name: "Moving costs", amount: 3000 },
      { name: "Mortgage", amount: 1500.75, endMonth: null },
    ]);
  });

  it("clears the figures for a home to buy when renting is picked instead", async () => {
    const { user, changes } = open("moveHome");
    await user.selectOptions(pick(PLAN_MOVE_HOME.month), "2027-04");
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.buyWay }));
    await user.type(type(PLAN_MOVE_HOME.deposit), "30000");
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.rentWay }));
    expect(type(PLAN_MOVE_HOME.deposit).value).toBe("");
    await user.type(type(PLAN_MOVE_HOME.rent), "1200");
    await user.type(type(PLAN_MOVE_HOME.deposit), "1400");
    expect(changes()).toMatchObject([
      { name: "Home deposit", amount: 1400 },
      { name: "Rent", amount: 1200, category: "housing" },
    ]);
  });

  it("outside the UK, asks for the tax and names no UK one", async () => {
    const { user } = open(emptyPlanDraft("moveHome", null));
    await user.click(screen.getByRole("radio", { name: PLAN_MOVE_HOME.buyWay }));
    expect(type(new RegExp(PLAN_MOVE_HOME.tax))).toBeDefined();
    expect(screen.queryByText(STAMP_DUTY.place)).toBeNull();
  });

  it("offers nothing to add when the tax cannot be worked out", () => {
    open("selfEmployed", { pay: planPay({ taxRegion: "SCOTLAND" }, new Date("2027-05-15")) });
    expect(screen.queryByRole("button", { name: "Add to plan" })).toBeNull();
    expect(press("Cancel")).toBeDefined();
  });
});

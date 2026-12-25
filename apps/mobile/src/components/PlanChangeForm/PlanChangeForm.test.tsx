import { FIELD_ERRORS } from "@flump/copy/accountForms";
import { PLAN_FORM, PLAN_STARTER_NAME } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { PLAN_STARTERS } from "@flump/finance-engine/plans";
import type { PlanStarter, PlanStarterDraft } from "@flump/finance-engine/plans";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { draftChanges } from "../../features/budget/plans/planDrafts";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanChangeForm } from "./PlanChangeForm";
import type { PlanChangeFormProps } from "./PlanChangeForm";
import { planChangeFormStates } from "./PlanChangeForm.states";

const THIS_MONTH = "2026-11";
const LODGER = "77777777-7777-4777-8777-777777777721";
const COUNCIL_TAX = "77777777-7777-4777-8777-777777777722";
const f = (name: string) => screen.getByTestId(`plan-change-form-${name}`);

function Held({
  starter,
  over,
  onDraft,
  ...handlers
}: {
  starter: PlanStarter;
  over: Partial<PlanChangeFormProps>;
  onDraft: (draft: PlanStarterDraft) => void;
  onSubmit: () => void;
  onInvalid: () => void;
}) {
  const [draft, setDraft] = useState(planChangeFormStates[starter].draft);
  return (
    <PlanChangeForm
      {...planChangeFormStates[starter]}
      {...over}
      {...handlers}
      draft={draft}
      onChange={(next) => {
        onDraft(next);
        setDraft(next);
      }}
    />
  );
}

async function show(starter: PlanStarter, over: Partial<PlanChangeFormProps> = {}) {
  const held: { draft: PlanStarterDraft } = { draft: planChangeFormStates[starter].draft };
  const onSubmit = jest.fn();
  const onInvalid = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <Held
        starter={starter}
        over={over}
        onDraft={(draft) => {
          held.draft = draft;
        }}
        onSubmit={onSubmit}
        onInvalid={onInvalid}
      />
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  const select = async (field: string, option: string) => {
    await user.press(f(field));
    await user.press(screen.getByTestId(`plan-change-form-${field}-option-${option}`));
  };
  const changes = () => {
    let id = 0;
    return draftChanges(held.draft, { thisMonth: THIS_MONTH, editing: null }, () => {
      id += 1;
      return `id-${id}`;
    });
  };
  return { user, select, changes, onSubmit, onInvalid };
}

describe("PlanChangeForm", () => {
  it.each(PLAN_STARTERS)("starts with nothing filled in and asks for it: %s", async (starter) => {
    const { user, onSubmit, onInvalid } = await show(starter);
    expect(screen.getByRole("header", { name: PLAN_STARTER_NAME[starter] })).toBeOnTheScreen();
    expect(screen.queryByText(/£\d/)).not.toBeOnTheScreen();
    await user.press(f("submit"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(f("fix")).toBeOnTheScreen();
    expect(
      screen.getByText(PLAN_FORM_PROBLEM[starter === "haveChild" ? "whose" : "from"]),
    ).toBeOnTheScreen();
  });

  it("going self-employed asks for job pay again in another tax year", async () => {
    const { user, select } = await show("selfEmployed");
    await select("from-month", "03");
    await user.type(f("jobFirst"), "27000");
    await user.type(f("taxTaken"), "2000");
    await select("from-month", "02");
    expect(f("jobFirst")).toHaveDisplayValue(/27/);
    await select("from-month", "05");
    expect(f("jobFirst")).toHaveDisplayValue("");
    expect(f("taxTaken")).toHaveDisplayValue("");
  });

  it("a big cost paid in one go", async () => {
    const { user, select, changes, onSubmit } = await show("bigCost");
    const ways = within(f("way")).getAllByRole("radio");
    expect(ways).toHaveLength(2);
    expect(within(f("way")).queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form-amount")).not.toBeOnTheScreen();
    await user.type(f("name"), "Boiler");
    await select("from-month", "03");
    await user.press(f("way-once"));
    await user.type(f("amount"), "3000");
    await user.press(f("submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(changes()).toEqual([
      expect.objectContaining({
        name: "Boiler",
        amount: 3000,
        startMonth: "2027-03",
        endMonth: "2027-03",
      }),
    ]);
  });

  it("a big cost paid monthly adds up what was typed", async () => {
    const { user, select, changes } = await show("bigCost");
    await user.type(f("name"), "Boiler");
    await select("from-month", "03");
    await user.press(f("way-monthly"));
    await user.type(f("amount"), "500");
    await user.type(f("monthly"), "100");
    expect(screen.queryByTestId("plan-change-form-total")).not.toBeOnTheScreen();
    await user.type(f("payments"), "12");
    // 500 + 100 x 12 = 1,700
    expect(screen.getByText("Total paid: £1,700")).toBeOnTheScreen();
    expect(changes()).toHaveLength(2);
    await user.press(f("way-once"));
    expect(f("amount").props.value).toBe("");
  });

  it("a spell of lower pay", async () => {
    const { user, select, changes } = await show("lowerPay");
    expect(screen.getByText(PLAN_FORM.lowerPayHint)).toBeOnTheScreen();
    await user.press(f("line-take_home"));
    await user.type(f("amount"), "900");
    await select("from-month", "01");
    await select("to-month", "04");
    expect(changes()).toEqual([
      {
        id: "id-1",
        kind: "amount",
        line: { link: "take_home" },
        lineName: "Take-home pay",
        to: { amount: 900, frequency: "monthly" },
        fromMonth: "2027-01",
        toMonth: "2027-04",
      },
    ]);
  });

  it("new hours: worked out as they are typed, and handed back as new take-home pay", async () => {
    const { user, select, changes } = await show("newPay");
    await user.press(f("line-take_home"));
    await user.press(f("newPayBy-hours"));
    await user.type(f("hoursNow"), "37.5");
    await user.type(f("hoursNew"), "30");
    await select("from-month", "03");
    // £36,000 x 30 / 37.5 = £28,800. Less tax of (28,800 - 12,570) x 20% = £3,246 and National
    // Insurance of 16,230 x 8% = £1,298.40: £24,255.60 a year, £2,021.30 a month.
    expect(changes()).toEqual([
      {
        id: "id-1",
        kind: "amount",
        line: { link: "take_home" },
        lineName: "Take-home pay",
        to: { amount: 2021, frequency: "monthly" },
        fromMonth: "2027-03",
        toMonth: null,
      },
    ]);
  });

  it("new pay on a joint line: asks for the whole take-home instead", async () => {
    const { lines } = planChangeFormStates.newPay;
    const { user, select, changes } = await show("newPay", {
      lines: { ...lines, all: lines.income.map((line) => ({ ...line, joint: true })) },
    });
    await user.press(f("line-take_home"));
    expect(screen.queryByTestId("plan-change-form-newPayBy-hours")).not.toBeOnTheScreen();
    expect(screen.getByText(PLAN_FORM.jointPayHint)).toBeOnTheScreen();
    await user.type(f("amount"), "4000");
    await select("from-month", "03");
    expect(changes()).toEqual([
      expect.objectContaining({ to: { amount: 4000, frequency: "monthly" } }),
    ]);
  });

  it("lower pay on a joint line: says the whole take-home is wanted", async () => {
    const { lines } = planChangeFormStates.lowerPay;
    const { user } = await show("lowerPay", {
      lines: { ...lines, all: lines.income.map((line) => ({ ...line, joint: true })) },
    });
    expect(screen.queryByText(PLAN_FORM.jointPayHint)).not.toBeOnTheScreen();
    await user.press(f("line-take_home"));
    expect(screen.getByText(PLAN_FORM.jointPayHint)).toBeOnTheScreen();
  });

  it("new pay offers no one-off income, and moving home no income or savings", async () => {
    const { lines } = planChangeFormStates.newPay;
    const [pay, lodger] = lines.income;
    const form = (starter: "newPay" | "moveHome") => (
      <ThemeProvider scheme="light">
        <PlanChangeForm
          {...planChangeFormStates[starter]}
          lines={{
            ...lines,
            income: [pay, lodger].flatMap((line) =>
              line ? [{ ...line, oneOff: line.key === LODGER }] : [],
            ),
          }}
        />
      </ThemeProvider>
    );
    await render(form("newPay"));
    expect(f("line-take_home")).toBeOnTheScreen();
    expect(screen.queryByTestId(`plan-change-form-line-${LODGER}`)).not.toBeOnTheScreen();
    await screen.rerender(form("moveHome"));
    expect(screen.getAllByRole("checkbox").map((box) => String(box.props.testID))).toEqual([
      `plan-change-form-line-${COUNCIL_TAX}`,
    ]);
  });

  it("moving to rent: stops the lines ticked and adds what was typed", async () => {
    const { user, select, changes, onSubmit } = await show("moveHome");
    await select("from-month", "03");
    await user.press(f("homeWay-rent"));
    await user.press(f(`line-${COUNCIL_TAX}`));
    await user.type(f("rent"), "1100");
    await user.type(f("deposit"), "1300");
    await user.type(f("councilTax"), "150");
    await user.press(f("submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const march = { startMonth: "2027-03" };
    expect(changes()).toEqual([
      expect.objectContaining({ kind: "stop", lineName: "Council tax", fromMonth: "2027-03" }),
      expect.objectContaining({
        ...march,
        name: "Home deposit",
        amount: 1300,
        endMonth: "2027-03",
      }),
      expect.objectContaining({ ...march, name: "Rent", amount: 1100, endMonth: null }),
      expect.objectContaining({ ...march, name: "Council tax", amount: 150, endMonth: null }),
    ]);
  });

  it("an amount it could not read does not hold the form up once its field is gone", async () => {
    const { user, select, onSubmit } = await show("moveHome");
    await select("from-month", "03");
    await user.press(f("homeWay-buy"));
    await user.type(f("price"), "200000");
    await user.press(f("place-WALES"));
    await user.press(f("payBy-payment"));
    await user.type(f("payment"), "1.234");
    await user.type(f("deposit"), "200000");
    expect(screen.queryByTestId("plan-change-form-payment")).not.toBeOnTheScreen();
    await user.press(f("submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("an optional amount it cannot read is still put right first", async () => {
    const { user, select, onSubmit } = await show("moveHome");
    await select("from-month", "03");
    await user.press(f("homeWay-rent"));
    await user.type(f("rent"), "1100");
    await user.type(f("deposit"), "0");
    await user.type(f("costs"), "1.234");
    await user.press(f("submit"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(FIELD_ERRORS.amount)).toBeOnTheScreen();
  });

  it("income stopped takes the lines ticked and any money still coming in", async () => {
    const { user, select, changes } = await show("incomeStopped");
    await user.press(f("line-take_home"));
    await user.press(f(`line-${LODGER}`));
    await user.press(f(`line-${LODGER}`));
    await user.type(f("amount"), "400");
    await select("from-month", "01");
    expect(changes()).toEqual([
      expect.objectContaining({ kind: "stop", line: { link: "take_home" }, toMonth: null }),
      expect.objectContaining({ kind: "add", isIncome: true, amount: 400 }),
    ]);
  });

  it("a cost going up by a percentage or to a new amount", async () => {
    const { user, select, changes } = await show("costUp");
    await select("line", COUNCIL_TAX);
    expect(screen.getByText(PLAN_FORM.wholeAmount)).toBeOnTheScreen();
    await user.type(f("value"), "2400");
    await select("from-month", "04");
    expect(changes()).toEqual([
      expect.objectContaining({ to: { amount: 2400, frequency: "annual" } }),
    ]);
    await user.press(f("by-percent"));
    expect(f("value").props.value).toBe("");
    expect(screen.getByText(PLAN_FORM.percentHint("2027-04"))).toBeOnTheScreen();
    await user.type(f("value"), "5");
    expect(changes()).toEqual([expect.objectContaining({ to: { percent: 5 } })]);
  });

  it.each(["changeLine", "costUp"] as const)(
    "%s does not ask how often of a cost paid once",
    async (starter) => {
      const { lines } = planChangeFormStates[starter];
      const once = (choices: typeof lines.all) =>
        choices.map((line) => ({ ...line, oneOff: line.key === COUNCIL_TAX }));
      const start = planChangeFormStates[starter].draft;
      const line = lines.all.find(({ key }) => key === COUNCIL_TAX) ?? null;
      const form = (oneOff: boolean) => (
        <ThemeProvider scheme="light">
          <PlanChangeForm
            {...planChangeFormStates[starter]}
            draft={"line" in start ? { ...start, line } : start}
            lines={
              oneOff ? { ...lines, all: once(lines.all), spending: once(lines.spending) } : lines
            }
          />
        </ThemeProvider>
      );
      await render(form(false));
      expect(f("frequency")).toBeOnTheScreen();
      await screen.rerender(form(true));
      expect(screen.queryByTestId("plan-change-form-frequency")).not.toBeOnTheScreen();
    },
  );

  it("a new line that is paid once has one month", async () => {
    const { user, select, changes } = await show("addLine");
    await user.type(f("name"), "Bonus");
    await user.press(f("direction-in"));
    expect(screen.queryByTestId("plan-change-form-category")).not.toBeOnTheScreen();
    await user.type(f("amount"), "750");
    await user.press(f("frequency-once"));
    await select("from-month", "12");
    expect(screen.queryByTestId("plan-change-form-to-month")).not.toBeOnTheScreen();
    expect(changes()).toEqual([
      expect.objectContaining({
        category: "income",
        isIncome: true,
        isEssential: true,
        startMonth: "2026-12",
        endMonth: "2026-12",
      }),
    ]);
  });

  it("a line changed keeps how often it is paid", async () => {
    const { user, select, changes } = await show("changeLine");
    await select("line", LODGER);
    await user.type(f("amount"), "120");
    await select("from-month", "02");
    expect(changes()).toEqual([
      expect.objectContaining({
        line: { entryId: LODGER },
        lineName: "Lodger",
        to: { amount: 120, frequency: "weekly" },
      }),
    ]);
  });

  it("a line stopped for good", async () => {
    const { select, changes } = await show("stopLine");
    await select("line", COUNCIL_TAX);
    await select("from-month", "02");
    expect(changes()).toEqual([
      expect.objectContaining({ kind: "stop", fromMonth: "2027-02", toMonth: null }),
    ]);
  });

  it("refuses an amount over the limit in the account forms' words", async () => {
    const { user, select, onSubmit } = await show("bigCost");
    await user.type(f("name"), "Boiler");
    await select("from-month", "03");
    await user.press(f("way-once"));
    await user.type(f("amount"), "9999999999999");
    await user.press(f("submit"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText(PLAN_FORM_PROBLEM.amount)).not.toBeOnTheScreen();
    expect(f("fix")).toBeOnTheScreen();
  });

  it.each(Object.entries(planChangeFormStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanChangeForm {...props} />);
  });
});

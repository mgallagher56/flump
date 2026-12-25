import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import { NEXT_YEAR_PROBLEM, PLAN_NEXT_YEAR } from "@flump/copy/planNextYear";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { nextYearChanges, nextYearProblems } from "@flump/finance-engine/plans";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { everyString } from "../../testing/everyString";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanNextYear } from "./PlanNextYear";
import type { PlanNextYearProps } from "./PlanNextYear";
import { planNextYearStates } from "./PlanNextYear.states";

const f = (name: string) => screen.getByTestId(`plan-next-${name}`);

function Held({ onDraft, ...props }: PlanNextYearProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanNextYear
      {...props}
      draft={draft}
      onDraft={(next) => {
        onDraft(next);
        setDraft(next);
      }}
    />
  );
}

async function show(props: PlanNextYearProps, hidden = false) {
  const held = { draft: props.draft };
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <Held
          {...props}
          onDraft={(draft) => {
            held.draft = draft;
          }}
        />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  const changes = () =>
    nextYearChanges(held.draft, () => "id", PLAN_LINE_WORDS).map((change) =>
      change.kind === "add"
        ? [change.name, change.amount, change.startMonth]
        : change.kind === "amount"
          ? [change.lineName, change.to, change.fromMonth]
          : [change.lineName],
    );
  const problems = () => nextYearProblems(held.draft);
  return { changes, problems, user: userEvent.setup() };
}

describe("PlanNextYear", () => {
  it("starts with every line the same, no percentage and nothing ticked", async () => {
    const { changes } = await show(planNextYearStates.start);
    expect(screen.getByText("This plans January 2027 to December 2027.")).toBeOnTheScreen();
    expect(f("pay-same")).toBeChecked();
    expect(f("rent-same")).toBeChecked();
    expect(screen.queryByRole("checkbox", { checked: true })).not.toBeOnTheScreen();
    expect(f("group-0-percent").props.value).toBe("");
    expect(screen.getByText("Nursery ends in August 2027")).toBeOnTheScreen();
    expect(changes()).toEqual([]);
  });

  it("turns each answer into a change, a percentage into an amount to the penny", async () => {
    const { changes, user } = await show(planNextYearStates.start);
    await user.press(f("pay-changes"));
    expect(screen.getByText(PLAN_NEXT_YEAR.incomeHint)).toBeOnTheScreen();
    await user.type(f("pay-amount"), "2500");
    await user.press(f("pay-from"));
    await user.press(f("pay-from-option-2027-04"));
    await user.type(f("group-0-percent"), "7.5");
    await user.press(f("group-0-from"));
    await user.press(f("group-0-from-option-2027-04"));
    // 120 + 7.5% = 129.
    expect(screen.getByText("£120 becomes £129 a month.")).toBeOnTheScreen();
    expect(f("phone")).toBeDisabled();
    await user.press(f("energy"));
    await user.type(f("car"), "660");
    await user.press(f("again-xmas"));
    expect(changes()).toEqual([
      ["Pay", { amount: 2500, frequency: "monthly" }, "2027-04"],
      ["Energy", { amount: 129, frequency: "monthly" }, "2027-04"],
      ["Car insurance", { amount: 660, frequency: "annual" }, "2027-03"],
      ["Christmas", 480, "2027-12"],
    ]);
    await user.press(f("pay-same"));
    await user.press(f("energy"));
    await user.press(f("again-xmas"));
    await user.clear(f("car"));
    expect(changes()).toEqual([]);
  });

  it("shows the year's totals beside the budget's own", async () => {
    await show(planNextYearStates.answered);
    expect(within(f("yours")).getByLabelText("Left over, £1,140")).toBeOnTheScreen();
    expect(within(f("withPlan")).getByLabelText("Left over, £1,630")).toBeOnTheScreen();
    expect(within(f("withPlan")).getByText("Illustration")).toBeOnTheScreen();
  });

  it("says why there are no totals while a line is not set", async () => {
    await show(planNextYearStates.noTotals);
    expect(screen.getByText(PLAN_NEXT_YEAR.noTotals)).toBeOnTheScreen();
  });

  it("says what is missing under each answer, once it was sent", async () => {
    await show(planNextYearStates.wrong);
    expect(screen.getByText(NEXT_YEAR_PROBLEM.amount)).toBeOnTheScreen();
    expect(screen.getAllByText(NEXT_YEAR_PROBLEM.from)).toHaveLength(2);
    expect(screen.getByText(NEXT_YEAR_PROBLEM.percent)).toBeOnTheScreen();
  });

  it("holds the form back while an amount or a percentage cannot be read", async () => {
    const { problems, user } = await show(planNextYearStates.start);
    await user.type(f("car"), "6..0");
    expect(problems()).toEqual([{ part: "line", key: "car", field: "amount" }]);
    await user.clear(f("car"));
    expect(problems()).toEqual([]);
    await user.type(f("group-0-percent"), "x");
    expect(problems()).toContainEqual({ part: "rise", key: "bills", field: "percent" });
  });

  it("names each field by its line or group, and says what the budget already changes", async () => {
    await show(planNextYearStates.changing);
    expect(screen.getByText(/^Your budget changes it to £1,050 a month from/)).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(PLAN_NEXT_YEAR.replacesLater))).toBeOnTheScreen();
    expect(screen.getByText(PLAN_NEXT_YEAR.planned("Pay"))).toBeOnTheScreen();
    expect(
      screen.getByLabelText(PLAN_NEXT_YEAR.fieldOf(PLAN_NEXT_YEAR.newAmount.monthly, "Rent")),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(PLAN_NEXT_YEAR.fieldOf(PLAN_NEXT_YEAR.percent, "Bills")),
    ).toBeOnTheScreen();
  });

  it("says so when no line runs next year", async () => {
    await show(planNextYearStates.empty);
    expect(screen.getByText(PLAN_NEXT_YEAR.empty)).toBeOnTheScreen();
  });

  it("Hide amounts hides every figure from the budget", async () => {
    await show(planNextYearStates.answered, true);
    expect(everyString().filter((text) => /£\d/.test(text))).toEqual([]);
    expect(screen.queryByText(/Hidden/)).toBeNull();
    expect(
      screen.getByText(`${HIDE_AMOUNTS.mask} becomes ${HIDE_AMOUNTS.mask} a month.`),
    ).toBeOnTheScreen();
    expect(f("energy").props.accessibilityHint).toBe("Hidden becomes Hidden a month.");
    expect(f("again-xmas").props.accessibilityHint).toBe(
      "Your budget has Hidden for Christmas in December 2026.",
    );
  });

  it.each(Object.entries(planNextYearStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanNextYear {...props} />);
  });
});

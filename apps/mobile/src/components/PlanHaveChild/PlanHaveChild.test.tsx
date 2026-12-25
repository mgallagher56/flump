import { CHILD_BENEFIT } from "@flump/copy/childBenefit";
import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { PLAN_HAVE_CHILD } from "@flump/copy/planAChangeForms";
import { withHaveChild } from "@flump/finance-engine/plans";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { everyString } from "../../testing/everyString";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanHaveChild } from "./PlanHaveChild";
import type { PlanHaveChildProps } from "./PlanHaveChild";
import { planHaveChildStates } from "./PlanHaveChild.states";

const f = (name: string) => screen.getByTestId(`child-${name}`);

function Held({ onDraft, ...props }: PlanHaveChildProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanHaveChild
      {...props}
      draft={draft}
      onDraft={(next) => {
        const worked = withHaveChild(props.pay, next, () => false);
        onDraft(worked);
        setDraft(worked);
      }}
    />
  );
}

async function show(props: PlanHaveChildProps, hidden = false) {
  const onDraft = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <Held {...props} onDraft={onDraft} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  return { onDraft, user: userEvent.setup() };
}

describe("PlanHaveChild", () => {
  it("starts with nothing picked and says what a saved plan keeps", async () => {
    await show(planHaveChildStates.start);
    expect(screen.getByText(PLAN_HAVE_CHILD.keeps)).toBeOnTheScreen();
    expect(screen.getAllByRole("radio", { checked: false })).toHaveLength(6);
    expect(screen.queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByTestId("child-mine")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("child-childcareFrom")).not.toBeOnTheScreen();
  });

  it("asks about each parent whose pay changes", async () => {
    const { user } = await show(planHaveChildStates.start);
    await user.press(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.whoseSecond }));
    expect(f("second")).toBeOnTheScreen();
    expect(screen.queryByTestId("child-mine")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.whoseNeither }));
    expect(screen.queryByTestId("child-second")).not.toBeOnTheScreen();
  });

  it("shows Child Benefit with every line the policy puts beside it", async () => {
    await show(planHaveChildStates.both);
    const words = everyString().join(" ");
    // 27.05 x 53 weeks / 12 = 119.47. 28.00 x 52 / 12 = 121.33.
    for (const line of [
      "£119.47 a month from March 2027",
      "£121.33 a month from April 2027",
      PLAN_HAVE_CHILD.beforeCharge,
      CHILD_BENEFIT.notChecked,
      PLAN_HAVE_CHILD.monthlyShare,
      PLAN_HAVE_CHILD.announced("2027/28"),
      PLAN_HAVE_CHILD.latestRates("2027/28"),
      ZONE.unverifiedBanner,
    ]) {
      expect(words).toContain(line);
    }
  });

  it("clears the children when Child Benefit is not counted", async () => {
    const { user, onDraft } = await show(planHaveChildStates.both);
    await user.press(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.no }));
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ benefit: "no", children: null, counted: null, benefitFrom: null }),
    );
    expect(screen.queryByTestId("child-child-benefit")).not.toBeOnTheScreen();
  });

  it("opens the childcare calculator", async () => {
    const onOpenChildcare = jest.fn();
    const { user } = await show({ ...planHaveChildStates.start, onOpenChildcare });
    await user.press(screen.getByRole("link", { name: PLAN_HAVE_CHILD.childcareLink }));
    expect(onOpenChildcare).toHaveBeenCalledTimes(1);
  });

  it("names nothing from the UK elsewhere", async () => {
    await show(planHaveChildStates.abroad);
    expect(f("benefitFrom")).toBeOnTheScreen();
    expect(everyString().join(" ")).not.toMatch(
      /Child Benefit|High Income|statutory|maternity|GOV\.UK|calculator/i,
    );
  });

  it("shows no amount while amounts are hidden", async () => {
    await show(planHaveChildStates.both, true);
    expect(everyString().filter((line) => /£(119|121)|£\d,\d{3}/.test(line))).toEqual([]);
    expect(f("child-benefit")).toBeOnTheScreen();
    expect(f("mine-months")).toBeOnTheScreen();
  });

  it("shows every problem beside its field", async () => {
    await show(planHaveChildStates.wrong);
    for (const field of [
      "childNothing",
      "whose",
      "mineLine",
      "mineType",
      "secondSalary",
      "benefit",
      "children",
      "counted",
    ] as const) {
      expect(screen.getAllByText(PLAN_FORM_PROBLEM[field]).length).toBeGreaterThan(0);
    }
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(<PlanHaveChild {...planHaveChildStates.both} />);
  });

  it("says so when the budget has no money in, once a parent is picked", async () => {
    const { user } = await show({ ...planHaveChildStates.start, offered: [] });
    expect(screen.queryByTestId("child-no-income")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("radio", { name: PLAN_HAVE_CHILD.whoseMine }));
    expect(screen.getByTestId("child-no-income")).toBeOnTheScreen();
  });

  it("shows the guidance once, beside the first figure", async () => {
    await show(planHaveChildStates.both);
    expect(f("mine-notice")).toBeOnTheScreen();
    expect(f("second-notice-lead")).toBeOnTheScreen();
    expect(f("child-benefit-notice-lead")).toBeOnTheScreen();
  });

  it("shows the guidance beside Child Benefit when no pay is shown", async () => {
    const { both } = planHaveChildStates;
    await show({ ...both, draft: { ...both.draft, whose: "neither" } });
    expect(f("child-benefit-notice")).toBeOnTheScreen();
  });
});

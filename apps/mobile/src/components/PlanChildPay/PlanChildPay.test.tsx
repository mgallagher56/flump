import { LEAVE_TYPE_NAME, PARENTAL_LEAVE } from "@flump/copy/parentalLeave";
import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_HAVE_CHILD } from "@flump/copy/planAChangeForms";
import { UK_LEAVE_TYPES } from "@flump/finance-engine/pay";
import { withHaveChild } from "@flump/finance-engine/plans";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { Linking } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanChildPay } from "./PlanChildPay";
import type { PlanChildPayProps } from "./PlanChildPay";
import { planChildPayStates } from "./PlanChildPay.states";

const f = (name: string) => screen.getByTestId(`child-${name}`);

function Held({ onDraft, ...props }: PlanChildPayProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanChildPay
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

async function show(props: PlanChildPayProps) {
  const onDraft = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <Held {...props} onDraft={onDraft} />
    </ThemeProvider>,
  );
  return { onDraft, user: userEvent.setup() };
}

describe("PlanChildPay", () => {
  it("asks for the line, the leave and its month before anything else", async () => {
    await show(planChildPayStates.start);
    expect([f("mineLine"), f("mineType"), f("mineFrom")]).toHaveLength(3);
    expect(screen.queryByTestId("child-mineWeeks")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("child-mine-months")).not.toBeOnTheScreen();
  });

  it("asks for the weeks of the leave picked and holds them to its most", async () => {
    const { user, onDraft } = await show(planChildPayStates.start);
    await user.press(f("mineType"));
    await user.press(f("mineType-option-paternity"));
    expect(screen.getByText(PLAN_HAVE_CHILD.weeksHint(2))).toBeOnTheScreen();
    await user.type(f("mineWeeks"), "2");
    expect(onDraft.mock.lastCall[0].mine.leave).toMatchObject({ type: "paternity", weeksOff: 2 });
  });

  it("shows each month with the lines the policy puts beside it", async () => {
    await show(planChildPayStates.mine);
    expect(f("mine-months")).toBeOnTheScreen();
    expect(screen.getByText("May 2027")).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(PARENTAL_LEAVE.qualify))).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(PLAN_HAVE_CHILD.onePerBirth))).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(PLAN_HAVE_CHILD.perParent))).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(ZONE.unverifiedBanner))).toBeOnTheScreen();
    expect(screen.queryByText(PLAN_HAVE_CHILD.secondAssumes)).not.toBeOnTheScreen();
  });

  it("asks for the second parent's salary and employer pay and says what it takes as read", async () => {
    const { user, onDraft } = await show(planChildPayStates.second);
    expect(f("secondSalary")).toBeOnTheScreen();
    expect(screen.getByText(PLAN_HAVE_CHILD.secondAssumes)).toBeOnTheScreen();
    await user.type(f("secondWeeks1"), "2");
    await user.type(f("secondPercent1"), "100");
    expect(onDraft.mock.lastCall[0].second.leave.employerPay[0]).toEqual({
      weeks: 2,
      percent: 100,
    });
  });

  it("asks for the whole take-home pay of a joint line", async () => {
    await show(planChildPayStates.joint);
    expect(f("mineAmount")).toBeOnTheScreen();
    expect(screen.getByText(PLAN_FORM.jointPayHint)).toBeOnTheScreen();
    expect(screen.queryByTestId("child-mineType")).not.toBeOnTheScreen();
  });

  it("asks for typed pay outside the UK", async () => {
    await show(planChildPayStates.abroad);
    expect(f("secondAmount")).toBeOnTheScreen();
    expect(screen.queryByText(LEAVE_TYPE_NAME.maternity)).not.toBeOnTheScreen();
  });

  it("opens GOV.UK for who can get the leave", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { user } = await show(planChildPayStates.mine);
    await user.press(f("mine-guide"));
    expect(openURL).toHaveBeenCalledWith(UK_LEAVE_TYPES.maternity.eligibility);
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(<PlanChildPay {...planChildPayStates.second} />);
  });

  it("says which tax rates it takes as read when no region is saved", async () => {
    await show(planChildPayStates.noRegion);
    expect(screen.getByText(/^Assuming England/)).toBeOnTheScreen();
  });
});

import { LEAVE_TYPE_NAME, PARENTAL_LEAVE } from "@flump/copy/parentalLeave";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_HAVE_CHILD } from "@flump/copy/planAChangeForms";
import type { HaveChildDraft, PayPage, PlanDraftField } from "@flump/finance-engine/plans";
import { DELTA_PANEL_COPY } from "@repo/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import {
  CHILD_PAY,
  CHILD_PAY_ABROAD,
  CHILD_PAY_NO_REGION,
  openedChildDraft,
  TypedChild,
} from "../PlanHaveChild/planHaveChild.fixtures";

const open = (
  whose: "mine" | "second" | "both",
  {
    pay = CHILD_PAY,
    ...over
  }: { pay?: PayPage; joint?: string; wrong?: ReadonlyArray<PlanDraftField> } = {},
) => {
  let latest: HaveChildDraft = { ...openedChildDraft(pay), whose };
  render(
    <TypedChild
      pay={pay}
      start={latest}
      onLatest={(draft) => {
        latest = draft;
      }}
      {...over}
    />,
  );
  return { user: userEvent.setup(), latest: () => latest };
};
const parent = (name: "mine" | "second") => {
  const group = within(screen.getByRole("group", { name: PLAN_HAVE_CHILD[name] }));
  return {
    group,
    pick: (label: string) => group.getByRole("combobox", { name: label }),
    weeks: () => group.getByRole("textbox", { name: PLAN_HAVE_CHILD.weeksOff }),
  };
};

describe("PlanChildPay", () => {
  it("works out pay month by month and says what the figures rest on", async () => {
    const { user, latest } = open("mine");
    const { group, pick, weeks } = parent("mine");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.line.mine), "mine");
    await user.selectOptions(pick(PARENTAL_LEAVE.startMonth), "2027-05");
    expect(screen.queryByTestId("plan-child-mine-months")).toBeNull();
    await user.selectOptions(pick(PLAN_HAVE_CHILD.type), "maternity");
    await user.type(weeks(), "39");
    expect(latest().mine.plan?.months).toHaveLength(9);
    const months = screen.getByTestId("plan-child-mine-months");
    expect(months.textContent).toContain("May 2027");
    expect(months.textContent).toContain(DELTA_PANEL_COPY.unverifiedBanner);
    for (const words of [
      PARENTAL_LEAVE.qualify,
      PLAN_HAVE_CHILD.onePerBirth,
      PLAN_HAVE_CHILD.perParent,
    ]) {
      expect(group.getByText(new RegExp(words))).toBeDefined();
    }
    expect(group.getByRole("link", { name: /Maternity leave on GOV.UK/ })).toBeDefined();
    expect(group.queryByText(PLAN_HAVE_CHILD.secondAssumes)).toBeNull();
  });

  it("asks for the second parent's salary and says what it takes as read", async () => {
    const { user, latest } = open("second");
    const { group, pick, weeks } = parent("second");
    expect(group.getByText(PLAN_HAVE_CHILD.noSecondLine)).toBeDefined();
    await user.type(group.getByRole("textbox", { name: PLAN_HAVE_CHILD.salary }), "40000");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.type), "paternity");
    await user.selectOptions(pick(PARENTAL_LEAVE.startMonth), "2027-05");
    await user.type(weeks(), "2");
    expect(latest().second.plan?.months).toHaveLength(1);
    expect(group.getByText(PLAN_HAVE_CHILD.secondAssumes)).toBeDefined();
  });

  it("shows the weeks left when leave is shared", async () => {
    const { user } = open("both");
    const [mine, second] = [parent("mine"), parent("second")];
    await user.selectOptions(mine.pick(PLAN_HAVE_CHILD.type), "maternity");
    await user.type(mine.weeks(), "30");
    await user.selectOptions(second.pick(PLAN_HAVE_CHILD.type), "sharedParental");
    // 52 - 30 = 22.
    expect(second.group.getByText(PLAN_HAVE_CHILD.weeksHint(22))).toBeDefined();
  });

  it("asks for the employer's own pay only when there is some", async () => {
    const { user, latest } = open("mine");
    const { group, pick } = parent("mine");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.type), "maternity");
    expect(group.queryByRole("textbox", { name: PARENTAL_LEAVE.runWeeks(1) })).toBeNull();
    await user.click(group.getByRole("switch", { name: PLAN_HAVE_CHILD.employer.mine }));
    await user.type(group.getByRole("textbox", { name: PARENTAL_LEAVE.runWeeks(1) }), "10");
    await user.type(group.getByRole("textbox", { name: PARENTAL_LEAVE.runPercent(1) }), "90");
    expect(latest().mine.leave.employerPay[0]).toEqual({ weeks: 10, percent: 90 });
  });

  it("asks for the weekly allowance, which no employer pays", async () => {
    const { user, latest } = open("mine");
    const { group, pick } = parent("mine");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.type), "maternityAllowance");
    expect(group.queryByRole("switch")).toBeNull();
    await user.type(group.getByRole("textbox", { name: PARENTAL_LEAVE.allowance }), "150");
    expect(latest().mine.leave.allowanceWeekly).toBe(150);
  });

  it("asks for the whole take-home pay of a joint line", async () => {
    const { user } = open("mine", { joint: "mine" });
    const { group, pick } = parent("mine");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.line.mine), "mine");
    expect(group.getByText(PLAN_FORM.jointPayHint)).toBeDefined();
    expect(group.queryByRole("combobox", { name: PLAN_HAVE_CHILD.type })).toBeNull();
  });

  it("asks for typed pay outside the UK", () => {
    open("mine", { pay: CHILD_PAY_ABROAD });
    const { group } = parent("mine");
    expect(group.getByRole("textbox", { name: PLAN_HAVE_CHILD.typedPay })).toBeDefined();
    expect(group.queryByText(LEAVE_TYPE_NAME.maternity)).toBeNull();
  });

  it("shows each problem beside its own parent", () => {
    open("both", { wrong: ["secondSalary"] });
    expect(parent("second").group.getByText(PLAN_FORM_PROBLEM.secondSalary)).toBeDefined();
    expect(parent("mine").group.queryByText(PLAN_FORM_PROBLEM.mineSalary)).toBeNull();
  });

  it("says which tax rates it takes as read when no region is saved", async () => {
    const { user } = open("mine", { pay: CHILD_PAY_NO_REGION });
    const { pick, weeks } = parent("mine");
    await user.selectOptions(pick(PLAN_HAVE_CHILD.type), "paternity");
    await user.selectOptions(pick(PARENTAL_LEAVE.startMonth), "2027-05");
    expect(screen.queryByText(/^Assuming England/)).toBeNull();
    await user.type(weeks(), "2");
    expect(screen.getByText(/^Assuming England/)).toBeDefined();
  });
});

import { CHILD_BENEFIT } from "@flump/copy/childBenefit";
import { PLAN_FORM, PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { PLAN_HAVE_CHILD } from "@flump/copy/planAChangeForms";
import { withChildLeaveType } from "@flump/finance-engine/plans";
import type { HaveChildDraft, PayPage, PlanDraftField } from "@flump/finance-engine/plans";
import { DELTA_PANEL_COPY } from "@repo/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import {
  CHILD_PAY,
  CHILD_PAY_ABROAD,
  openedChildDraft,
  TypedChild,
} from "./planHaveChild.fixtures";

const open = (pay: PayPage = CHILD_PAY, wrong: ReadonlyArray<PlanDraftField> = []) => {
  let latest = openedChildDraft(pay);
  const { container } = render(
    <TypedChild
      pay={pay}
      start={latest}
      wrong={wrong}
      onLatest={(draft: HaveChildDraft) => {
        latest = draft;
      }}
    />,
  );
  return { user: userEvent.setup(), latest: () => latest, container };
};
const radio = (group: string, name: string) =>
  within(screen.getByRole("group", { name: (words) => words.includes(group) })).getByRole("radio", {
    name,
  });
const months = () => screen.queryAllByRole("combobox").length;

describe("PlanHaveChild", () => {
  it("opens with nothing picked and says what a saved plan keeps", () => {
    open();
    expect(screen.getByText(PLAN_HAVE_CHILD.keeps)).toBeDefined();
    for (const one of screen.getAllByRole<HTMLInputElement>("radio")) {
      expect(one.checked).toBe(false);
    }
    expect(screen.queryByRole("group", { name: PLAN_HAVE_CHILD.mine })).toBeNull();
    expect(screen.queryByTestId("plan-child-benefit")).toBeNull();
  });

  it("asks about each parent whose pay changes", async () => {
    const { user } = open();
    await user.click(radio(PLAN_HAVE_CHILD.whose, PLAN_HAVE_CHILD.whoseBoth));
    expect(screen.getByRole("group", { name: PLAN_HAVE_CHILD.mine })).toBeDefined();
    expect(screen.getByRole("group", { name: PLAN_HAVE_CHILD.second })).toBeDefined();
    await user.click(radio(PLAN_HAVE_CHILD.whose, PLAN_HAVE_CHILD.whoseNeither));
    expect(screen.queryByRole("group", { name: PLAN_HAVE_CHILD.mine })).toBeNull();
  });

  it("shows Child Benefit with the charge, eligibility and unverified lines beside it", async () => {
    const { user, latest } = open();
    await user.click(radio(PLAN_HAVE_CHILD.benefit, PLAN_HAVE_CHILD.yes));
    await user.type(screen.getByRole("textbox", { name: PLAN_HAVE_CHILD.children }), "1");
    await user.type(screen.getByRole("textbox", { name: PLAN_HAVE_CHILD.counted }), "0");
    await user.selectOptions(
      screen.getByRole("combobox", { name: PLAN_HAVE_CHILD.benefitFrom }),
      "2027-03",
    );
    const result = screen.getByTestId("plan-child-benefit");
    // 27.05 x 53 weeks / 12 = 119.47. 28.00 x 52 / 12 = 121.33.
    expect(result.textContent).toContain("£119.47 a month from March 2027");
    expect(result.textContent).toContain("£121.33 a month from April 2027");
    for (const words of [
      PLAN_HAVE_CHILD.beforeCharge,
      CHILD_BENEFIT.notChecked,
      PLAN_HAVE_CHILD.monthlyShare,
      PLAN_HAVE_CHILD.announced("2027/28"),
      PLAN_HAVE_CHILD.latestRates("2027/28"),
      DELTA_PANEL_COPY.unverifiedBanner,
    ]) {
      expect(result.textContent).toContain(words);
    }
    await user.click(radio(PLAN_HAVE_CHILD.benefit, PLAN_HAVE_CHILD.no));
    expect(latest()).toMatchObject({ children: null, counted: null, benefitFrom: null });
  });

  it("asks for the months of childcare and one-off costs once there is an amount", async () => {
    const { user } = open();
    expect(months()).toBe(0);
    await user.type(screen.getByRole("textbox", { name: /^Childcare/ }), "800");
    expect(months()).toBe(2);
    await user.type(screen.getByRole("textbox", { name: /^Other one-off costs/ }), "500");
    expect(months()).toBe(3);
    const link = screen.getByRole("link", { name: new RegExp(PLAN_HAVE_CHILD.childcareLink) });
    expect([link.getAttribute("href"), link.getAttribute("target")]).toEqual([
      "/tools/childcare-cost-calculator",
      "_blank",
    ]);
  });

  it("names nothing from the UK elsewhere", async () => {
    const { user, container } = open(CHILD_PAY_ABROAD);
    await user.click(radio(PLAN_HAVE_CHILD.whose, PLAN_HAVE_CHILD.whoseBoth));
    await user.type(screen.getByRole("textbox", { name: /^Money for children/ }), "140");
    expect(screen.getByRole("combobox", { name: PLAN_HAVE_CHILD.supportFrom })).toBeDefined();
    expect(container.textContent).not.toMatch(
      /Child Benefit|High Income|statutory|maternity|GOV\.UK|calculator/i,
    );
  });

  it("says when nothing has been added", () => {
    open(CHILD_PAY, ["childNothing"]);
    expect(screen.getByText(PLAN_FORM_PROBLEM.childNothing)).toBeDefined();
  });

  it("says so when the budget has no money in, once a parent is picked", async () => {
    render(<TypedChild offered={[]} pay={CHILD_PAY} start={openedChildDraft(CHILD_PAY)} />);
    const user = userEvent.setup();
    expect(screen.queryByText(PLAN_FORM.noIncomeLines)).toBeNull();
    await user.click(radio(PLAN_HAVE_CHILD.whose, PLAN_HAVE_CHILD.whoseMine));
    expect(screen.getByText(PLAN_FORM.noIncomeLines)).toBeDefined();
  });

  it("shows the guidance once, beside the first figure", () => {
    const start = openedChildDraft(CHILD_PAY);
    const leave = { ...withChildLeaveType("paternity"), weeksOff: 2 };
    const benefit = { benefit: "yes", children: 1, counted: 0, benefitFrom: "2027-03" } as const;
    const whole = (over: Partial<HaveChildDraft>) => {
      const { unmount } = render(
        <TypedChild pay={CHILD_PAY} start={{ ...start, ...benefit, ...over }} />,
      );
      const shown = screen.getAllByRole("note", { name: "Guidance, not advice" }).length;
      unmount();
      return shown;
    };
    expect(whole({ whose: "neither" })).toBe(1);
    expect(whole({ whose: "mine", mine: { ...start.mine, from: "2027-05", leave } })).toBe(1);
  });
});

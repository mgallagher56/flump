import { PLAN_FORM_PROBLEM, PLAN_SELF_EMPLOYED } from "@flump/copy/planAChangeForms";
import { emptyPlanDraft, planPay } from "@flump/finance-engine/plans";
import type { PayPage, PlanDraftField, SelfEmployedDraft } from "@flump/finance-engine/plans";
import { DELTA_PANEL_COPY } from "@repo/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { describe, expect, it } from "vite-plus/test";
import { PlanSelfEmployed } from "./PlanSelfEmployed";

const PAY = { ref: { link: "take_home" as const }, name: "Pay" };
const THIS_MONTH = "2027-01";
const on = (taxRegion: "ENGLAND" | "SCOTLAND", today = "2027-01-15T12:00:00Z") =>
  planPay({ taxRegion }, new Date(today));

function startOn(pay: PayPage): SelfEmployedDraft {
  const draft = emptyPlanDraft("selfEmployed", pay);
  if (draft.starter !== "selfEmployed") {
    throw new Error("The wrong form opened.");
  }
  return draft;
}

const Typed: FC<{ start: SelfEmployedDraft; wrong: ReadonlyArray<PlanDraftField> }> = ({
  start,
  wrong,
}) => {
  const [draft, setDraft] = useState(start);
  return (
    <PlanSelfEmployed
      draft={draft}
      hasNotice={false}
      offered={[PAY]}
      thisMonth={THIS_MONTH}
      wrong={wrong}
      onDraft={setDraft}
    />
  );
};
const open = (
  over: Partial<SelfEmployedDraft> = {},
  pay = on("ENGLAND"),
  wrong: ReadonlyArray<PlanDraftField> = [],
) => {
  render(<Typed start={{ ...startOn(pay), ...over }} wrong={wrong} />);
  return userEvent.setup();
};
const box = (name: string | RegExp) => screen.getByRole<HTMLInputElement>("textbox", { name });
const cells = (name: string) =>
  screen
    .getAllByRole("row", { name: (words) => words.startsWith(name) })
    .map((row) => within(row).getByRole("cell").textContent);
const tax = () => screen.queryByTestId("plan-self-employed-tax");

describe("<PlanSelfEmployed />", () => {
  it("works out the tax on new work and when it leaves", async () => {
    const user = open();
    expect(screen.getByText(PLAN_SELF_EMPLOYED.keeps)).toBeDefined();
    await user.selectOptions(screen.getByRole("combobox"), "2027-01");
    await user.click(screen.getByRole("radio", { name: PLAN_SELF_EMPLOYED.same }));
    await user.type(box(/^Left after costs each month/), "3000");
    await user.type(box(/jobs in the 2026\/27 tax year/), "27000");
    expect(tax()).toBeNull();
    await user.type(box(/^Pay before tax from jobs in each later/), "0");
    // 2026/27: 4,686 - 2,886 = 1,800 over 3 months. 2027/28: 4,686 + 1,405.80 = 6,091.80 over 12.
    expect(
      screen.getAllByRole("table").map((table) => table.querySelector("caption")?.textContent),
    ).toEqual(["Tax year 2026/27", "Tax year 2027/28", "Tax year 2028/29"]);
    expect(cells("Estimated tax to pay").slice(0, 2)).toEqual(["£1,800", "£6,092"]);
    expect(cells("To set aside each month").slice(0, 2)).toEqual(["£600", "£508"]);
    // 1,800 + 900 on account, then 900.
    expect(screen.getByText("£2,700 in January 2028")).toBeDefined();
    expect(screen.getByText("£900 in July 2028")).toBeDefined();
    expect(tax()?.textContent).toContain(
      `Every year uses the 2026/27 rates.${PLAN_SELF_EMPLOYED.leftOut}`,
    );
    expect(tax()?.textContent.startsWith("Illustration")).toBe(true);
    expect(tax()?.textContent).toContain(DELTA_PANEL_COPY.unverifiedBanner);
    await user.type(box(/^Tax already taken/), "3514.50");
    // 4,686 - 3,514.50 = 1,171.50.
    expect(cells("Estimated tax to pay")[0]).toMatch(/^£1,17[12]$/);
  });

  it("clears job pay when the work moves to another tax year", async () => {
    const user = open({ month: "2027-03", by: "same", jobFirst: 27_000, taxTaken: 2000 });
    await user.selectOptions(screen.getByRole("combobox"), "2027-04");
    expect(box(/jobs in the 2027\/28 tax year/).value).toBe("");
    expect(box(/^Tax already taken/).value).toBe("");
  });

  it("gives each of the first 12 months its own field, and clears them on the other way", async () => {
    const user = open({ month: "2027-02", by: "months" });
    const group = screen.getByRole("group", { name: PLAN_SELF_EMPLOYED.profitMonths });
    expect(within(group).getAllByRole("textbox")).toHaveLength(13);
    await user.type(within(group).getByRole("textbox", { name: /^February 2027/ }), "100");
    await user.click(screen.getByRole("radio", { name: PLAN_SELF_EMPLOYED.same }));
    await user.click(screen.getByRole("radio", { name: PLAN_SELF_EMPLOYED.months }));
    expect(box(/^February 2027/).value).toBe("");
  });

  it("says when no month has an amount", () => {
    open({ month: "2027-02", by: "months" }, undefined, ["profitMonths"]);
    expect(
      screen.getByRole("group", {
        name: PLAN_SELF_EMPLOYED.profitMonths,
        description: `Error: ${PLAN_FORM_PROBLEM.profitMonths}`,
      }),
    ).toBeDefined();
  });

  it("shows no figure or field where the rates are not published", () => {
    open({}, on("SCOTLAND", "2027-05-15T12:00:00Z"));
    expect(
      screen.getByText(/^Scottish Income Tax rates for 2027\/28 are not published/),
    ).toBeDefined();
    expect(screen.queryAllByRole("textbox")).toEqual([]);
  });

  it("shows nothing of the UK's rules elsewhere", () => {
    render(
      <Typed
        start={startOn(planPay({ country: "IE" }, new Date("2027-01-15T12:00:00Z")))}
        wrong={[]}
      />,
    );
    expect(screen.getByText(PLAN_FORM_PROBLEM.taxRates)).toBeDefined();
    expect(screen.queryByText(/P45|HMRC/)).toBeNull();
  });
});

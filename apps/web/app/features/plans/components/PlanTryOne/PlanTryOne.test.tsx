import { PLAN_FORM } from "@flump/copy/planAChange";
import { THINGS_TO_TRY } from "@flump/copy/thingsToTry";
import { emptyTryDraft, PLAN_TRIES } from "@flump/finance-engine/plans";
import type { PlanTry, TryDraft } from "@flump/finance-engine/plans";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { planBasisFrom } from "../../planBasis";
import { BUDGET_ROWS, GYM, PLAN_ROWS } from "../../plans.fixtures";
import { PlanTryOne } from "./PlanTryOne";

const { facts } = planBasisFrom({
  ...PLAN_ROWS,
  budgetEntries: BUDGET_ROWS.map((row) =>
    row.id === GYM ? { ...row, frequency: "annual", ownership: "joint", sharePercent: 50 } : row,
  ),
});
const GYM_LINE = { ref: { entryId: GYM }, name: "Gym" };

const show = (option: PlanTry, over: Partial<TryDraft> = {}, words: Array<string> = []) => {
  const onDraft = vi.fn<(draft: TryDraft) => void>();
  render(
    <PlanTryOne
      draft={{ ...emptyTryDraft(option), ...over }}
      facts={facts}
      offered={[GYM_LINE]}
      words={words}
      wrong={[]}
      onDraft={onDraft}
    />,
  );
  return onDraft;
};
const labels = () =>
  [...document.querySelectorAll("label")].map((label) =>
    (label.textContent ?? "").replace(/\s*(\*|\(optional\)|\(required\)).*$/i, "").trim(),
  );

describe("<PlanTryOne />", () => {
  it.each([
    ["newAmount", [THINGS_TO_TRY.cost, PLAN_FORM.newAmount, "How often", "From", "Until"]],
    ["pause", [THINGS_TO_TRY.cost, "From", "Until"]],
    ["setAside", [THINGS_TO_TRY.savingsLine, THINGS_TO_TRY.setAside, "From", "Until"]],
    ["moveOneOff", [THINGS_TO_TRY.cost, THINGS_TO_TRY.newMonth]],
    ["extraMoney", [THINGS_TO_TRY.extra, "From", "Until"]],
  ] as const)("%s asks only for what it needs", (option, asked) => {
    show(option);
    expect(PLAN_TRIES).toContain(option);
    expect(labels()).toEqual(asked);
  });

  it("takes how often the picked cost is paid, and nothing for a pause", async () => {
    const onDraft = show("newAmount");
    await userEvent.selectOptions(screen.getByLabelText(new RegExp(THINGS_TO_TRY.cost)), "Gym");
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ line: GYM_LINE, amount: null, frequency: "annual" }),
    );
  });

  it("asks for the whole amount of a joint line", () => {
    show("newAmount", { line: GYM_LINE });
    expect(screen.getByText(PLAN_FORM.wholeAmount)).toBeDefined();
  });

  it("labels the result an illustration, and nothing before there is one", () => {
    show("pause");
    expect(screen.queryByText("Illustration")).toBeNull();
    show("pause", {}, ["With this change, the next 12 months are short by £100."]);
    expect(screen.getByText("Illustration")).toBeDefined();
  });
});

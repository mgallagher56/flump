import { PLAN_MOVE_HOME } from "@flump/copy/planAChangeForms";
import { emptyPlanDraft, planPay, withHomeWay } from "@flump/finance-engine/plans";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanMoveHome } from "./PlanMoveHome";

const show = (country: string) => {
  const pay = planPay({ country }, new Date("2027-01-15T12:00:00Z"));
  const draft = emptyPlanDraft("moveHome", pay);
  if (draft.starter !== "moveHome") {
    throw new Error("The wrong form opened.");
  }
  render(
    <PlanMoveHome
      draft={withHomeWay(draft, "buy")}
      hasNotice={false}
      offered={[]}
      wrong={[]}
      onDraft={vi.fn()}
    />,
  );
};
const councilTax = () =>
  screen.queryByRole("textbox", { name: new RegExp(PLAN_MOVE_HOME.councilTax) });

describe("PlanMoveHome", () => {
  it("asks for council tax in the UK", () => {
    show("GB");
    expect(councilTax()).not.toBeNull();
  });

  it("asks for a typed tax and no council tax elsewhere", () => {
    show("IE");
    expect(councilTax()).toBeNull();
    expect(screen.getByRole("textbox", { name: new RegExp(PLAN_MOVE_HOME.tax) })).toBeDefined();
  });
});

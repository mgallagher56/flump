import { PLAN_STARTER_DETAIL, PLAN_STARTER_NAME } from "@flump/copy/planAChange";
import { PLAN_STARTERS } from "@flump/finance-engine/plans";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanStarterPicker } from "./PlanStarterPicker";

describe("<PlanStarterPicker />", () => {
  it("offers every starter in the engine's order, none picked", () => {
    const onPick = vi.fn();
    render(
      <>
        <h2 id="heading">What would change?</h2>
        <PlanStarterPicker labelledBy="heading" starters={PLAN_STARTERS} onPick={onPick} />
      </>,
    );
    expect(screen.getByRole("list", { name: "What would change?" })).toBeDefined();
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(
      PLAN_STARTERS.map((starter) => PLAN_STARTER_NAME[starter] + PLAN_STARTER_DETAIL[starter]),
    );
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /If my income stopped/ }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("incomeStopped");
  });
});

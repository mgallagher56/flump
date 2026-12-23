import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BulkStateBar } from "./BulkStateBar";

const feature = (key: FeatureKey, state: AdminFeatureDto["state"]): AdminFeatureDto => ({
  key,
  state,
  defaultState: "off",
  saved: false,
  updatedAt: null,
  reviews: [],
});
const BUDGET = feature("budget", "off");
const DEBT = feature("debt", "testers");
const PAY = feature("pay", "on");

const show = (props: Partial<ComponentProps<typeof BulkStateBar>> = {}) => {
  const onSetState = vi.fn();
  const onClear = vi.fn();
  render(
    <BulkStateBar
      hiddenCount={0}
      selected={[BUDGET, DEBT]}
      onClear={onClear}
      onSetState={onSetState}
      {...props}
    />,
  );
  return { onSetState, onClear };
};
const button = (label: string) =>
  screen.getByRole("button", { name: `Set the selected areas to ${label}` });

describe("<BulkStateBar />", () => {
  it("sends only the areas not already in the state, with no question", () => {
    const { onSetState } = show();
    fireEvent.click(button("Testers"));
    expect(onSetState).toHaveBeenCalledExactlyOnceWith([BUDGET], "testers");
  });

  it("asks before switching areas on for everyone", () => {
    const { onSetState } = show({ selected: [BUDGET, DEBT, PAY] });
    fireEvent.click(button("On"));
    expect(onSetState).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Set to On" }));
    expect(onSetState).toHaveBeenCalledExactlyOnceWith([BUDGET, DEBT], "on");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("changes nothing when the question is cancelled", () => {
    const { onSetState } = show({ selected: [PAY] });
    fireEvent.click(button("Off"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSetState).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("offers no state every selected area is already in", () => {
    show({ selected: [BUDGET] });
    expect(button("Off")).toHaveProperty("disabled", true);
    expect(button("Testers")).toHaveProperty("disabled", false);
  });

  it("counts the selected areas and those not shown", () => {
    show({ hiddenCount: 1 });
    expect(screen.getByText("2 areas selected, 1 not shown")).toBeTruthy();
  });

  it("clears the selection", () => {
    const { onClear } = show();
    fireEvent.click(screen.getByRole("button", { name: "Clear the selection" }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it("takes no press while saving", () => {
    const { onSetState } = show({ pending: true });
    fireEvent.click(button("Testers"));
    expect(onSetState).not.toHaveBeenCalled();
  });
});

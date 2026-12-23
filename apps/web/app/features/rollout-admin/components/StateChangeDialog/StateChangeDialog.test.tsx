import { FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StateChangeDialog } from "./StateChangeDialog";

const feature = (
  key: FeatureKey,
  state: AdminFeatureDto["state"],
  steps: ReadonlyArray<AdminFeatureDto["reviews"][number]["step"]> = [],
): AdminFeatureDto => ({
  key,
  state,
  defaultState: "off",
  saved: false,
  updatedAt: null,
  reviews: steps.map((step, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index}`,
    step,
    checkedBy: "Marc",
    checkedOn: "2026-12-14",
    link: null,
    note: null,
    createdAt: "2026-12-14T10:00:00.000Z",
  })),
});

const show = (features: Array<AdminFeatureDto>, to: AdminFeatureDto["state"] | null) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <StateChangeDialog features={features} to={to} onCancel={onCancel} onConfirm={onConfirm} />,
  );
  return { onConfirm, onCancel };
};

describe("<StateChangeDialog />", () => {
  it("shows nothing until a change is asked for", () => {
    show([feature("budget", "off")], null);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("names the one area and its steps not recorded when switching it on", () => {
    const { onConfirm } = show(
      [feature("budget", "testers", FEATURE_REVIEW_STEPS.slice(0, 5))],
      "on",
    );
    expect(
      screen.getByRole("alertdialog", { name: "Switch Budget on for everyone?" }),
    ).toBeTruthy();
    expect(screen.getByText("Everyone who uses Flump will be able to use Budget.")).toBeTruthy();
    expect(
      screen.getByText(
        "Not recorded yet: Offline use and updates checked on a real phone; Two testers for a week, no blocking bugs.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set to On" }));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith("on");
  });

  it("says nothing of steps when every one is recorded", () => {
    show([feature("budget", "off", FEATURE_REVIEW_STEPS)], "on");
    expect(screen.queryByText(/not recorded/i)).toBeNull();
  });

  it("names several areas and counts those with steps not recorded", () => {
    show(
      [
        feature("budget", "off", FEATURE_REVIEW_STEPS),
        feature("debt", "off"),
        feature("plus", "off"),
      ],
      "on",
    );
    expect(
      screen.getByRole("alertdialog", { name: "Switch 3 areas on for everyone?" }),
    ).toBeTruthy();
    expect(
      screen.getByText("Everyone who uses Flump will be able to use Budget, Debt and Flump Plus."),
    ).toBeTruthy();
    expect(screen.getByText("Review steps are not all recorded for 2 areas.")).toBeTruthy();
  });

  it("names only the areas people lose when taking some away", () => {
    const { onCancel, onConfirm } = show(
      [feature("budget", "on"), feature("debt", "testers"), feature("plus", "on")],
      "off",
    );
    expect(screen.getByRole("alertdialog", { name: "Set 3 areas to Off?" })).toBeTruthy();
    expect(
      screen.getByText(
        "Budget and Flump Plus are on for everyone now. After this, nobody can use them.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("says only testers keep an area moved from On to Testers", () => {
    show([feature("budget", "on")], "testers");
    expect(
      screen.getByText("Budget is on for everyone now. After this, only testers can use it."),
    ).toBeTruthy();
  });
});

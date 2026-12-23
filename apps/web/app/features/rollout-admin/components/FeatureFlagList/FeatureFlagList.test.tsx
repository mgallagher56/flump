import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureFlagList } from "./FeatureFlagList";

const router = vi.hoisted(() => {
  const bulk: { state: string; data?: unknown } = { state: "idle" };
  return { submit: vi.fn<(...args: Array<unknown>) => void>(), bulk };
});
vi.mock("react-router", () => ({
  useFetcher: ({ key }: { key: string }) =>
    key === "rollout-bulk"
      ? { ...router.bulk, submit: router.submit }
      : { state: "idle", data: undefined, submit: router.submit },
}));

const VERSION = "2026-12-15T09:30:00.123Z";
const feature = (
  key: FeatureKey,
  state: AdminFeatureDto["state"],
  saved = false,
): AdminFeatureDto => ({
  key,
  state,
  defaultState: "off",
  saved,
  updatedAt: saved ? VERSION : null,
  reviews: [],
});
const FEATURES = [
  feature("budget", "on"),
  feature("debt", "off", true),
  feature("mortgage", "testers"),
  feature("mortgageEstimates", "off"),
];

const list = (features = FEATURES) => <FeatureFlagList features={features} today="2026-12-16" />;
const names = () =>
  within(screen.getByRole("list", { name: "Areas" }))
    .getAllByRole("checkbox")
    .map((box) => box.closest("label")?.textContent);
const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));
const isTicked = (name: string) => screen.getByRole("checkbox", { name }).matches(":checked");
const steps = (name: string) =>
  screen.getByRole("button", { name: `0 of 7 steps recorded for ${name}` });
const search = (value: string) =>
  fireEvent.change(screen.getByLabelText("Search areas"), { target: { value } });
const show = (label: string) => fireEvent.click(screen.getByRole("radio", { name: label }));

describe("<FeatureFlagList />", () => {
  beforeEach(() => {
    router.submit.mockClear();
    router.bulk = { state: "idle" };
  });

  it("opens one area's review steps at a time", () => {
    render(list());
    const open = () =>
      ["Budget", "Debt"].map((name) => steps(name).getAttribute("aria-expanded") === "true");
    expect(open()).toEqual([false, false]);
    fireEvent.click(steps("Budget"));
    expect(open()).toEqual([true, false]);
    fireEvent.click(steps("Debt"));
    expect(open()).toEqual([false, true]);
    fireEvent.click(steps("Debt"));
    expect(open()).toEqual([false, false]);
  });

  it("finds areas by name and filters them by state", () => {
    render(list());
    expect(names()).toEqual(["Budget", "Debt", "Mortgage", "Mortgage estimates"]);
    search("MORT");
    expect(names()).toEqual(["Mortgage", "Mortgage estimates"]);
    show("Off 2");
    expect(names()).toEqual(["Mortgage estimates"]);
    search("");
    expect(names()).toEqual(["Debt", "Mortgage estimates"]);
  });

  it("says when nothing matches, and shows every area again", () => {
    render(list());
    search("pension");
    expect(screen.getByText("No areas match.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show all areas" }));
    expect(names()).toHaveLength(4);
  });

  it("keeps a row changed by hand in view until the filter is chosen again", () => {
    const { rerender } = render(list());
    show("Off 2");
    fireEvent.click(
      within(screen.getByRole("group", { name: "State of Debt" })).getByRole("radio", {
        name: "Testers",
      }),
    );
    rerender(list(FEATURES.map((f) => (f.key === "debt" ? { ...f, state: "testers" } : f))));
    expect(names()).toEqual(["Debt", "Mortgage estimates"]);
    show("Testers 2");
    show("Off 1");
    expect(names()).toEqual(["Mortgage estimates"]);
  });

  it("selects only the areas shown, and keeps them selected when the search changes", () => {
    render(list());
    expect(screen.queryByRole("group", { name: "Change the selected areas" })).toBeNull();
    search("mortgage");
    tick("Select all shown");
    search("");
    expect(["Budget", "Debt", "Mortgage", "Mortgage estimates"].map(isTicked)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(screen.getByRole("checkbox", { name: "Select all" })).toHaveProperty(
      "indeterminate",
      true,
    );
    search("debt");
    expect(screen.getByText("2 areas selected, 2 not shown")).toBeTruthy();
  });

  it("sets the ticked areas in one change, with the version of each saved one", () => {
    render(list());
    tick("Debt");
    tick("Mortgage");
    tick("Mortgage estimates");
    fireEvent.click(screen.getByRole("button", { name: "Set the selected areas to Testers" }));
    // Mortgage is with testers already, so it is not sent.
    expect(router.submit).toHaveBeenCalledExactlyOnceWith(
      {
        intent: "setStates",
        state: "testers",
        changes: JSON.stringify([
          { key: "debt", version: VERSION },
          { key: "mortgageEstimates", version: null },
        ]),
      },
      { method: "POST", action: "/app/features" },
    );
  });

  it("says what was set, unticks it and closes on the next tick", () => {
    const { rerender } = render(list());
    tick("Debt");
    router.bulk = {
      state: "idle",
      data: {
        intent: "setStates",
        success: true,
        state: "testers",
        changed: ["debt"],
        notChanged: [],
      },
    };
    rerender(list());
    const result = screen.getByText("1 area set to Testers.");
    expect(document.activeElement?.contains(result)).toBe(true);
    expect(isTicked("Debt")).toBe(false);
    tick("Budget");
    expect(screen.queryByText("1 area set to Testers.")).toBeNull();
  });

  it("names the areas not saved and keeps them ticked", () => {
    const { rerender } = render(list());
    tick("Debt");
    tick("Mortgage estimates");
    router.bulk = {
      state: "idle",
      data: {
        intent: "setStates",
        success: false,
        state: "testers",
        changed: ["debt"],
        notChanged: ["mortgageEstimates"],
        error: "Try again.",
      },
    };
    rerender(list());
    expect(
      screen.getByText("1 area set to Testers. Not changed: Mortgage estimates. Try again."),
    ).toBeTruthy();
    expect([isTicked("Debt"), isTicked("Mortgage estimates")]).toEqual([false, true]);
  });

  it("keeps every tick when the whole change is refused", () => {
    const { rerender } = render(list());
    tick("Debt");
    router.bulk = { state: "idle", data: { success: false, error: "That did not work." } };
    rerender(list());
    expect(screen.getByText("That did not work.")).toBeTruthy();
    expect(isTicked("Debt")).toBe(true);
  });
});

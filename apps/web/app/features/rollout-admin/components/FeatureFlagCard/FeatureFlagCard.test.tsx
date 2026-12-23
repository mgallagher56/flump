import type { AdminFeatureDto } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureFlagCard, STATE_SAVE_ERROR } from "./FeatureFlagCard";

// Each change has its own fetcher, keyed `rollout-<change>-<key>`: data and state are set per change.
const router = vi.hoisted(() => ({
  submit: vi.fn<(...args: Array<unknown>) => void>(),
  data: new Map<string, unknown>(),
  state: new Map<string, string>(),
}));
const changeOf = (key: string) => key.split("-")[1] ?? "";

vi.mock("react-router", () => ({
  useFetcher: ({ key }: { key: string }) => ({
    state: router.state.get(changeOf(key)) ?? "idle",
    data: router.data.get(changeOf(key)),
    formData: undefined,
    submit: router.submit,
  }),
}));

const UNSAVED: AdminFeatureDto = {
  key: "budget",
  state: "off",
  defaultState: "off",
  saved: false,
  updatedAt: null,
  reviews: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      step: "walkThrough",
      checkedBy: "Marc",
      checkedOn: "2026-12-14",
      link: null,
      note: null,
      createdAt: "2026-12-14T10:00:00.000Z",
    },
  ],
};

const TODAY = "2026-12-16";

const SAVED: AdminFeatureDto = {
  ...UNSAVED,
  state: "testers",
  saved: true,
  updatedAt: "2026-12-15T09:30:00.123Z",
};

const stateSelect = () => screen.getByLabelText("State of Budget");
const saveButton = () => screen.getByRole("button", { name: /^Save state of Budget/ });

describe("<FeatureFlagCard />", () => {
  beforeEach(() => {
    router.submit.mockClear();
    router.data.clear();
    router.state.clear();
  });

  it("names the area, its state and whether it is the default", () => {
    const { rerender } = render(
      <FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={UNSAVED} />,
    );
    expect(screen.getByRole("heading", { name: /Budget/ })).toBeTruthy();
    expect(screen.getByText("This is the default (Off). You have not set it.")).toBeTruthy();
    expect(screen.getByText("1 of 7 steps recorded.")).toBeTruthy();
    rerender(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />);
    expect(screen.getByText("The default is Off. You set this on 15 Dec 2026.")).toBeTruthy();
    expect(stateSelect()).toHaveProperty("value", "testers");
  });

  it("closed, is one line: the name, the state and the steps recorded, opened by its name", () => {
    const onOpenChange = vi.fn();
    render(
      <FeatureFlagCard feature={SAVED} open={false} today={TODAY} onOpenChange={onOpenChange} />,
    );
    const toggle = screen.getByRole("button", { name: "Budget" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("rollout-budget-header-summary").textContent).toMatch(
      /^\d of 7 steps recorded\.$/,
    );
    fireEvent.click(toggle);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("sends a saved area's version with the new state", () => {
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />);
    fireEvent.change(stateSelect(), { target: { value: "on" } });
    fireEvent.click(saveButton());
    expect(router.submit).toHaveBeenCalledWith(
      { intent: "setState", key: "budget", state: "on", version: SAVED.updatedAt },
      { method: "POST", action: "/app/features" },
    );
  });

  it("sends no version for an area with no saved state", () => {
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={UNSAVED} />);
    fireEvent.change(stateSelect(), { target: { value: "testers" } });
    fireEvent.click(saveButton());
    expect(router.submit).toHaveBeenCalledWith(
      { intent: "setState", key: "budget", state: "testers" },
      { method: "POST", action: "/app/features" },
    );
  });

  it("names the missing steps only when moving up, and still lets the state be saved", () => {
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />);
    expect(screen.queryByText(/^Not recorded yet/)).toBeNull();
    fireEvent.change(stateSelect(), { target: { value: "off" } });
    expect(screen.queryByText(/^Not recorded yet/)).toBeNull();
    fireEvent.change(stateSelect(), { target: { value: "on" } });
    const warning = screen.getByText(/^Not recorded yet/);
    expect(warning.textContent).toContain("Automated tests green");
    expect(warning.textContent).not.toContain("Walk-through");
    expect(saveButton()).toHaveProperty("disabled", false);
  });

  it("says nothing is missing once every step is recorded", () => {
    const steps = [
      "walkThrough",
      "automatedTests",
      "accessibility",
      "copy",
      "signOff",
      "phoneOffline",
      "testerWeek",
    ] as const;
    const full: AdminFeatureDto = {
      ...SAVED,
      reviews: steps.map((step, i) => ({
        ...UNSAVED.reviews[0],
        id: `00000000-0000-4000-8000-00000000000${i}`,
        step,
      })),
    };
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={full} />);
    fireEvent.change(stateSelect(), { target: { value: "on" } });
    expect(screen.queryByText(/^Not recorded yet/)).toBeNull();
    expect(screen.getByText("7 of 7 steps recorded.")).toBeTruthy();
  });

  it("does not send the state it already has", () => {
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />);
    expect(saveButton()).toHaveProperty("disabled", true);
    fireEvent.change(stateSelect(), { target: { value: "on" } });
    fireEvent.change(stateSelect(), { target: { value: "testers" } });
    expect(saveButton()).toHaveProperty("disabled", true);
  });

  it("shows the conflict message the action gives, else a plain one", () => {
    const conflict =
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.";
    router.data.set("state", { success: false, error: conflict });
    const { rerender } = render(
      <FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />,
    );
    expect(screen.getByText(conflict)).toBeTruthy();
    router.data.set("state", { success: false });
    rerender(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={{ ...SAVED }} />);
    expect(screen.getByText(STATE_SAVE_ERROR)).toBeTruthy();
  });

  it("records a step and deletes a record through the rollout action", () => {
    render(<FeatureFlagCard open today={TODAY} onOpenChange={vi.fn()} feature={SAVED} />);
    fireEvent.change(screen.getByLabelText(/^Checked by/), { target: { value: "Marc" } });
    fireEvent.click(screen.getByRole("button", { name: "Record step" }));
    expect(router.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "addReview",
        key: "budget",
        step: "walkThrough",
        checkedBy: "Marc",
      }),
      { method: "POST", action: "/app/features" },
    );
    fireEvent.click(screen.getByRole("button", { name: /^Delete Walk-through/ }));
    expect(router.submit).toHaveBeenLastCalledWith(
      { intent: "deleteReview", key: "budget", id: UNSAVED.reviews[0].id },
      { method: "POST", action: "/app/features" },
    );
  });
});

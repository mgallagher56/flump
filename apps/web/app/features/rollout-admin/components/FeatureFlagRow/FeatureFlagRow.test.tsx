import type { AdminFeatureDto } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureFlagRow, STATE_SAVE_ERROR } from "./FeatureFlagRow";

const SIGN_IN_AGAIN = {
  message: RECENT_LOGIN,
  action: <button type="button">Sign in again</button>,
};

// Each change has its own fetcher, keyed `rollout-<change>-<key>`: data and state are set per change.
const router = vi.hoisted(() => ({
  submit: vi.fn<(...args: Array<unknown>) => void>(),
  data: new Map<string, unknown>(),
  state: new Map<string, string>(),
  formData: new Map<string, FormData>(),
}));
const changeOf = (key: string) => key.split("-")[1] ?? "";

vi.mock("react-router", () => ({
  useFetcher: ({ key }: { key: string }) => ({
    state: router.state.get(changeOf(key)) ?? "idle",
    data: router.data.get(changeOf(key)),
    formData: router.formData.get(changeOf(key)),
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

const stateGroup = () => screen.getByRole("group", { name: "State of Budget" });
const choice = (label: string) => within(stateGroup()).getByRole("radio", { name: label });
const isChosen = (label: string) => choice(label).matches(":checked");

const row = (props: Partial<ComponentProps<typeof FeatureFlagRow>> = {}) => (
  <FeatureFlagRow
    feature={SAVED}
    open={false}
    selected={false}
    signInAgain={SIGN_IN_AGAIN}
    today={TODAY}
    onOpenChange={vi.fn()}
    onSelectedChange={vi.fn()}
    {...props}
  />
);

describe("<FeatureFlagRow />", () => {
  beforeEach(() => {
    router.submit.mockClear();
    router.data.clear();
    router.state.clear();
    router.formData.clear();
  });

  it("shows the name, the state and the steps recorded without being opened", () => {
    const onOpenChange = vi.fn();
    render(row({ onOpenChange }));
    expect(screen.getByRole("checkbox", { name: "Budget" })).toHaveProperty("checked", false);
    expect([isChosen("Off"), isChosen("Testers"), isChosen("On")]).toEqual([false, true, false]);
    const steps = screen.getByRole("button", { name: "1 of 7 steps recorded for Budget" });
    expect(steps.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Record a step")).toBeNull();
    fireEvent.click(steps);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("opened, says whether the state is the default and when it was set", () => {
    const { rerender } = render(row({ open: true, feature: UNSAVED }));
    expect(screen.getByText("This is the default (Off). You have not set it.")).toBeTruthy();
    rerender(row({ open: true }));
    expect(screen.getByText("The default is Off. You set this on 15 Dec 2026.")).toBeTruthy();
  });

  it("ticks and unticks the area", () => {
    const onSelectedChange = vi.fn();
    const { rerender } = render(row({ onSelectedChange }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Budget" }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(true);
    rerender(row({ onSelectedChange, selected: true }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Budget" }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(false);
  });

  it("saves a change between Off and Testers in one press, with the version it read", () => {
    const onStateChange = vi.fn();
    render(row({ onStateChange }));
    fireEvent.click(choice("Off"));
    expect(router.submit).toHaveBeenCalledExactlyOnceWith(
      { intent: "setState", key: "budget", state: "off", version: SAVED.updatedAt },
      { method: "POST", action: "/app/features" },
    );
    expect(onStateChange).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("sends no version for an area with no saved state", () => {
    render(row({ feature: UNSAVED }));
    fireEvent.click(choice("Testers"));
    expect(router.submit).toHaveBeenCalledExactlyOnceWith(
      { intent: "setState", key: "budget", state: "testers" },
      { method: "POST", action: "/app/features" },
    );
  });

  it("asks before switching an area on for everyone, and saves only when confirmed", () => {
    render(row());
    fireEvent.click(choice("On"));
    expect(router.submit).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: "Switch Budget on for everyone?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(router.submit).not.toHaveBeenCalled();
    expect(isChosen("Testers")).toBe(true);

    fireEvent.click(choice("On"));
    fireEvent.click(screen.getByRole("button", { name: "Set to On" }));
    expect(router.submit).toHaveBeenCalledExactlyOnceWith(
      { intent: "setState", key: "budget", state: "on", version: SAVED.updatedAt },
      { method: "POST", action: "/app/features" },
    );
  });

  it("asks before taking an area away from everyone", () => {
    render(row({ feature: { ...SAVED, state: "on" } }));
    fireEvent.click(choice("Testers"));
    expect(router.submit).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "Set Budget to Testers?" })).toBeTruthy();
  });

  it("shows the state being saved at once and takes no second change until it is saved", () => {
    const sent = new FormData();
    sent.set("state", "off");
    router.state.set("state", "submitting");
    router.formData.set("state", sent);
    const { rerender } = render(row());
    expect(isChosen("Off")).toBe(true);
    expect(screen.getByText("Saving…")).toBeTruthy();
    fireEvent.click(choice("Testers"));
    fireEvent.click(choice("On"));
    expect(router.submit).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    router.state.clear();
    router.formData.clear();
    router.data.set("state", { success: true });
    rerender(row({ feature: { ...SAVED, state: "off" } }));
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("takes no change while several areas are being saved", () => {
    render(row({ busy: true }));
    fireEvent.click(choice("Off"));
    expect(router.submit).not.toHaveBeenCalled();
  });

  it("shows the conflict message the action gives, else a plain one", () => {
    const conflict =
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.";
    router.data.set("state", { success: false, error: conflict });
    const { rerender } = render(row());
    expect(screen.getByText(conflict)).toBeTruthy();
    expect(screen.queryByText("Saved")).toBeNull();
    router.data.set("state", { success: false });
    rerender(row({ feature: { ...SAVED } }));
    expect(screen.getByText(STATE_SAVE_ERROR)).toBeTruthy();
  });

  it.each(["state", "review", "delete"])(
    "offers signing in again when a %s change needs it",
    (change) => {
      router.data.set(change, { success: false, error: "That did not work." });
      const { rerender } = render(row({ open: true }));
      expect(screen.getByText("That did not work.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
      router.data.set(change, { success: false, error: RECENT_LOGIN });
      rerender(row({ open: true, feature: { ...SAVED } }));
      expect(screen.getByText(RECENT_LOGIN)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Sign in again" })).toBeTruthy();
    },
  );

  it("records a step and deletes a record through the rollout action", () => {
    render(row({ open: true }));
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

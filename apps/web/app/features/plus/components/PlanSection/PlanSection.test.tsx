import { RECENT_LOGIN } from "@flump/copy/conflict";
import { PLAN } from "@flump/copy/plan";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { SignInAgainButtonProps } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { PORTAL_FAILED } from "~/features/plus/plusCopy";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import {
  ADMIN_PLUS_FAILED,
  ADMIN_PLUS_HINT,
  ADMIN_PLUS_LABEL,
  PlanSection,
  PORTAL_NO_CUSTOMER,
} from "./PlanSection";

vi.mock("~/components/structure/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: ({ returnPath }: SignInAgainButtonProps) => (
    <button type="button">{`Sign in again to ${returnPath}`}</button>
  ),
}));

/** Renders with the rollout flags given, as the app shell provides them. */
const withFeatures = (features: RolloutFeatures, ui: ReactElement) =>
  render(<RolloutFeaturesContext.Provider value={features}>{ui}</RolloutFeaturesContext.Provider>);

// 23:30 UTC on 31 July is 00:30 on 1 August in London (BST, UTC+1): the London date shows.
const STRIPE_PLUS = {
  plus: true,
  until: "2026-07-31T23:30:00.000Z",
  source: "stripe",
  shared: false,
} as const;
const FREE = { plus: false, until: null, source: null, shared: false } as const;

describe("<PlanSection />", () => {
  it("on Flump, names the free plan with no date and links to the Plus page", () => {
    withFeatures(["plus"], <PlanSection entitlements={FREE} onManage={vi.fn()} />);
    expect(screen.getByTestId("plan-name").textContent).toBe("Flump");
    expect(screen.queryByTestId("plan-status")).toBeNull();
    expect(screen.getByRole("link", { name: "See Flump Plus" }).getAttribute("href")).toBe(
      "/app/plus",
    );
    expect(screen.queryByRole("button", { name: "Manage subscription" })).toBeNull();
  });

  it("on a Stripe plan, shows the London date it is paid until and opens the portal", () => {
    const onManage = vi.fn();
    withFeatures(["plus"], <PlanSection entitlements={STRIPE_PLUS} onManage={onManage} />);
    expect(screen.getByTestId("plan-name").textContent).toBe("Flump Plus");
    expect(screen.getByTestId("plan-status").textContent).toBe("Paid until 1 August 2026");
    expect(screen.queryByRole("link", { name: "See Flump Plus" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Manage subscription" }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it("on Plus given with no end date, says so and shows no button", () => {
    withFeatures(
      ["plus"],
      <PlanSection
        entitlements={{ plus: true, until: null, source: "manual", shared: false }}
        onManage={vi.fn()}
      />,
    );
    expect(screen.getByTestId("plan-status").textContent).toBe("No end date");
    expect(screen.queryByRole("button", { name: "Manage subscription" })).toBeNull();
  });

  it.each(["manual", "app_store", "play"] as const)(
    "on Plus from %s, shows the end date and no button",
    (source) => {
      withFeatures(
        ["plus"],
        <PlanSection
          entitlements={{ plus: true, until: "2027-01-16T12:00:00.000Z", source, shared: false }}
          onManage={vi.fn()}
        />,
      );
      expect(screen.getByTestId("plan-status").textContent).toBe("Until 16 January 2027");
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  it("says the plan could not be loaded when it was not read", () => {
    withFeatures(["plus"], <PlanSection entitlements={null} onManage={vi.fn()} />);
    expect(screen.getByTestId("plan-unavailable").textContent).toBe(PLAN.unavailableWeb);
    expect(screen.queryByTestId("plan-name")).toBeNull();
  });

  it("marks the button pending while the portal opens", () => {
    withFeatures(["plus"], <PlanSection entitlements={STRIPE_PLUS} managing onManage={vi.fn()} />);
    expect(screen.getByTestId("plan-manage").getAttribute("aria-busy")).toBe("true");
  });

  it.each([
    ["failed", PORTAL_FAILED],
    ["no_customer", PORTAL_NO_CUSTOMER],
  ] as const)("says why the portal did not open (%s)", (outcome, text) => {
    withFeatures(
      ["plus"],
      <PlanSection entitlements={STRIPE_PLUS} manageOutcome={outcome} onManage={vi.fn()} />,
    );
    // Something the person asked for did not happen: the error tone, read out at once.
    const note = screen.getByTestId("plan-manage-error");
    expect(note.getAttribute("role")).toBe("alert");
    expect(note.textContent).toBe(`Error: ${text}`);
  });

  it("renders nothing while the plus area is off", () => {
    const { container } = withFeatures(
      [],
      <PlanSection
        adminPlus={{ checked: false, pending: false, failed: false, onToggle: vi.fn() }}
        entitlements={STRIPE_PLUS}
        onManage={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
  });

  it("hides the admin Plus switch for non-admins", () => {
    withFeatures(["plus"], <PlanSection entitlements={FREE} onManage={vi.fn()} />);
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
  });

  it("toggles the admin Plus switch on and off, disables while pending, and shows a plain warning on error", () => {
    const onToggle = vi.fn();
    const { rerender } = withFeatures(
      ["plus"],
      <PlanSection
        adminPlus={{ checked: false, pending: false, failed: false, onToggle }}
        entitlements={FREE}
        onManage={vi.fn()}
      />,
    );
    const toggleOff = screen.getByRole("switch", { name: ADMIN_PLUS_LABEL });
    expect(toggleOff).toHaveProperty("checked", false);
    expect(screen.getByText(ADMIN_PLUS_HINT)).toBeDefined();
    fireEvent.click(toggleOff);
    expect(onToggle).toHaveBeenCalledWith(true);

    rerender(
      <RolloutFeaturesContext.Provider value={["plus"]}>
        <PlanSection
          adminPlus={{ checked: true, pending: false, failed: false, onToggle }}
          entitlements={{ plus: true, until: null, source: "manual", shared: false }}
          onManage={vi.fn()}
        />
      </RolloutFeaturesContext.Provider>,
    );
    const toggleOn = screen.getByRole("switch", { name: ADMIN_PLUS_LABEL });
    expect(toggleOn).toHaveProperty("checked", true);
    fireEvent.click(toggleOn);
    expect(onToggle).toHaveBeenCalledWith(false);

    rerender(
      <RolloutFeaturesContext.Provider value={["plus"]}>
        <PlanSection
          adminPlus={{ checked: false, pending: true, failed: true, onToggle }}
          entitlements={FREE}
          onManage={vi.fn()}
        />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.getByRole("switch", { name: ADMIN_PLUS_LABEL })).toHaveProperty("disabled", true);
    const err = screen.getByTestId("plan-admin-plus-error");
    expect(err.getAttribute("role")).toBe("alert");
    expect(err.textContent).toBe(`Error: ${ADMIN_PLUS_FAILED}`);
    expect(screen.queryByRole("button", { name: /Sign in again/ })).toBeNull();
  });

  it("offers signing in again, back to the plan, when the last sign-in is too old", () => {
    withFeatures(
      ["plus"],
      <PlanSection
        adminPlus={{
          checked: false,
          pending: false,
          failed: true,
          signInAgain: true,
          onToggle: vi.fn(),
        }}
        entitlements={FREE}
        onManage={vi.fn()}
      />,
    );
    expect(screen.getByText(RECENT_LOGIN)).toBeDefined();
    expect(screen.queryByText(ADMIN_PLUS_FAILED)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Sign in again to /app/settings?tab=plan" }),
    ).toBeDefined();
  });
});

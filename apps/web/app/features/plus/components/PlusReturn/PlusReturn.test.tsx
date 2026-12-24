import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import { PlusReturn } from "./PlusReturn";

/** Renders with the rollout flags given, as the app shell provides them. */
const withFeatures = (features: RolloutFeatures, ui: ReactElement) =>
  render(<RolloutFeaturesContext.Provider value={features}>{ui}</RolloutFeaturesContext.Provider>);

describe("<PlusReturn />", () => {
  it("while checking, says the payment is being confirmed, with the ways on already there", () => {
    withFeatures(["plus"], <PlusReturn status="checking" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Confirming your payment");
    expect(screen.getByRole("status").textContent).toBe("This usually takes a few seconds.");
    expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/app");
    expect(screen.getByRole("link", { name: "Go to Settings" }).getAttribute("href")).toBe(
      "/app/settings?tab=plan",
    );
  });

  it("once Plus shows, says they have it and links to Home and Settings", () => {
    withFeatures(["plus"], <PlusReturn status="plus" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("You have Flump Plus");
    expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/app");
    expect(screen.getByRole("link", { name: "Go to Settings" })).toBeDefined();
  });

  it("carries on with set-up from a file in place of Home, for someone who came from it", () => {
    withFeatures(["plus"], <PlusReturn carriesOn status="plus" />);
    expect(screen.getByRole("link", { name: "Carry on with your file" }).getAttribute("href")).toBe(
      "/app/start/ai",
    );
    expect(screen.queryByRole("link", { name: "Go to Home" })).toBeNull();
  });

  it.each(["checking", "timeout"] as const)(
    "never leads back to their file before the payment is confirmed (%s)",
    (status) => {
      withFeatures(["plus"], <PlusReturn carriesOn status={status} />);
      expect(screen.queryByRole("link", { name: "Carry on with your file" })).toBeNull();
      expect(screen.getByRole("link", { name: "Go to Home" })).toBeDefined();
    },
  );

  it("after the limit, says calmly that it can take a few minutes and links to Settings", () => {
    withFeatures(["plus"], <PlusReturn status="timeout" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Confirming your payment");
    expect(screen.getByRole("status").textContent).toBe(
      "Your payment can take a few minutes to confirm. You can check your plan in Settings later.",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "Go to Settings" }).getAttribute("href")).toBe(
      "/app/settings?tab=plan",
    );
  });

  it("renders nothing while the plus area is off", () => {
    const { container } = withFeatures([], <PlusReturn status="plus" />);
    expect(container.innerHTML).toBe("");
  });
});

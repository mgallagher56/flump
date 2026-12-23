import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import { PlusPrompt } from "./PlusPrompt";

/** Renders with the rollout flags given, as the app shell provides them. */
const withFeatures = (features: RolloutFeatures, ui: ReactElement) =>
  render(<RolloutFeaturesContext.Provider value={features}>{ui}</RolloutFeaturesContext.Provider>);

describe("<PlusPrompt />", () => {
  it.each([
    ["bankSync", "Connecting a bank is part of Flump Plus."],
    ["connectAi", "Connecting an AI assistant is part of Flump Plus."],
    [
      "invoices",
      "You have issued 3 invoices this month, the most on the free plan. Flump Plus has no limit.",
    ],
    [
      "receipts",
      "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on the free plan. Flump Plus has no limit.",
    ],
  ] as const)("says the %s fact as a note, with a link to the Plus page", (kind, text) => {
    withFeatures(["plus"], <PlusPrompt kind={kind} />);
    const prompt = screen.getByTestId("plus-prompt");
    // A quiet note (status), never an error (alert).
    expect(prompt.getAttribute("role")).toBe("status");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(prompt.textContent).toContain(text);
    expect(screen.getByRole("link", { name: "See Flump Plus" }).getAttribute("href")).toBe(
      "/app/plus",
    );
  });

  it("renders nothing before a click while the plus area is off", () => {
    const { container } = withFeatures(["workLog"], <PlusPrompt kind="invoices" />);
    expect(container.innerHTML).toBe("");
  });

  it("shows after a refusal even while the cached flags still say the plus area is off", () => {
    // The backend refuses for Plus only when the area is on for the caller, so its answer wins
    // over flags the web read up to ~30 s before the owner switched Plus on.
    withFeatures(["workLog"], <PlusPrompt kind="connectAi" refused />);
    const prompt = screen.getByTestId("plus-prompt");
    expect(prompt.getAttribute("data-plus-prompt")).toBe("connectAi");
    expect(prompt.textContent).toContain("Connecting an AI assistant is part of Flump Plus.");
  });
});

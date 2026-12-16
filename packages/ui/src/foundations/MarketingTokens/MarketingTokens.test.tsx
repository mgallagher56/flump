import { marketingDurations, marketingEasings, semanticTokens } from "@flump/tokens";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MarketingTokens } from "./MarketingTokens";

/** The dotted path of every token (an object with a `value`) under a token group. */
const paths = (tree: unknown, trail: Array<string>): Array<string> => {
  if (typeof tree !== "object" || tree === null) {
    throw new Error(`token ${trail.join(".")} is not a group or a token`);
  }
  if ("value" in tree) {
    return [trail.join(".")];
  }
  return Object.entries(tree).flatMap(([k, v]: [string, unknown]) => paths(v, [...trail, k]));
};

describe("MarketingTokens Foundation", () => {
  it("lists every orb and material token, read from the authored tokens", () => {
    render(<MarketingTokens />);
    const authored = [
      ...paths(semanticTokens.colors.orb, ["orb"]),
      // The marketing materials only: grain and stamp (app redesign W1), pointerLight (W2) and the
      // printed document's paper and ink are the web app's.
      ...paths(semanticTokens.colors.material.glass, ["material", "glass"]),
      ...paths(semanticTokens.colors.material.paper, ["material", "paper"]),
    ];
    expect(authored).toHaveLength(17);
    expect(Object.keys(semanticTokens.colors.material).sort()).toEqual([
      "document",
      "glass",
      "grain",
      "paper",
      "pointerLight",
      "stamp",
    ]);
    for (const token of authored) {
      expect(screen.getByTestId(`marketing-token-${token}`).textContent).toContain(token);
    }
  });

  it("shows text on both materials", () => {
    render(<MarketingTokens />);
    for (const id of ["marketing-sample-glass", "marketing-sample-paper"]) {
      const card = within(screen.getByTestId(id));
      for (const text of ["text.primary", "text.secondary", "text.muted"]) {
        expect(card.getByText(text)).toBeDefined();
      }
    }
  });

  it("lists the calm scale with its values, and only the calm scale", () => {
    render(<MarketingTokens />);
    const rows = within(screen.getByTestId("marketing-motion-scale")).getAllByRole("row");
    // A header row plus one row per duration and easing.
    expect(rows).toHaveLength(
      1 + Object.keys(marketingDurations).length + Object.keys(marketingEasings).length,
    );
    expect(screen.getByText("durations.marketing.glide")).toBeDefined();
    expect(screen.getByText("2240ms")).toBeDefined();
    expect(screen.queryByText(/durations\.fast/)).toBeNull();
  });
});

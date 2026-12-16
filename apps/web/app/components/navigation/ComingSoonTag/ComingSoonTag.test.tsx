import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import ComingSoonTag from "./ComingSoonTag";

// The shared i18n mock returns the key, so the tag reads "comingSoon" here ("Coming soon" in the
// app, from the locale file).
describe("ComingSoonTag", () => {
  it("says Coming soon, so a link holding it is named with it", () => {
    render(
      <a href="/app/savings">
        Savings <ComingSoonTag />
      </a>,
    );
    expect(screen.getByRole("link", { name: "Savings comingSoon" })).toBeDefined();
  });
});

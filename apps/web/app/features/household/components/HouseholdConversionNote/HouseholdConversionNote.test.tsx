import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HouseholdConversionNote } from "./HouseholdConversionNote";

const conversion = {
  currency: "GBP",
  rateDate: "2026-12-22",
  rates: [{ currency: "EUR", rate: 0.87 }],
};

describe("<HouseholdConversionNote />", () => {
  it("says the amounts are approximate, the rate and its day", () => {
    render(<HouseholdConversionNote conversion={conversion} />);
    expect(screen.getByTestId("household-conversion-note").textContent).toBe(
      "Converted amounts are approximate. €1 is £0.87, the rate for 22 Dec 2026.",
    );
  });

  it("adds on history that every month uses the one rate", () => {
    render(<HouseholdConversionNote conversion={conversion} history />);
    expect(screen.getByTestId("household-conversion-note").textContent).toMatch(
      /22 Dec 2026\. Every month uses the same day's rates/,
    );
  });

  it("shows nothing when nothing was converted", () => {
    const { container } = render(<HouseholdConversionNote conversion={null} />);
    expect(container.childElementCount).toBe(0);
  });
});

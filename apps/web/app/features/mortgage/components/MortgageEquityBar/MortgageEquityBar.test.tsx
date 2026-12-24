import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MortgageEquityBar } from "./MortgageEquityBar";

const PARTS = { home: 240_000, owed: 148_200, equity: 91_800, owedFraction: 0.6175 };

describe("MortgageEquityBar", () => {
  it("names the home, what is owed and the equity, with a bar in proportion", () => {
    const { container } = render(
      <MortgageEquityBar isProperty={false} parts={PARTS} isShare={false} shareNote={null} />,
    );
    expect(screen.getByRole("heading", { name: "Your home and your mortgage" })).toBeDefined();
    expect(screen.getByText("Home value £240,000, as you last saved it")).toBeDefined();
    const amounts = screen.getAllByRole("definition").map((d) => d.textContent);
    expect(amounts).toEqual(["£148,200", "£91,800"]);
    // The owed part lies over the whole bar: 148,200 of 240,000.
    expect(container.querySelector('[data-part="owed"]')?.getAttribute("width")).toBe("0.6175");
  });

  it("says whose share a joint home is, and calls a rental a property", () => {
    render(<MortgageEquityBar isProperty isShare parts={PARTS} shareNote="At your 50% share." />);
    expect(screen.getByRole("heading", { name: "Your property and your mortgage" })).toBeDefined();
    expect(
      screen.getByText("Your share of the property value, £240,000, as you last saved it"),
    ).toBeDefined();
    expect(screen.getByText("At your 50% share.")).toBeDefined();
  });
});

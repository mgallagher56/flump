import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { AdvertReportSection } from "./AdvertReportSection";

describe("AdvertReportSection", () => {
  it("shows each advert's accounts, set-ups and paying people", () => {
    render(
      <AdvertReportSection
        adverts={[{ advert: "meta-budget-jan", accounts: 1240, setUps: 812, paying: 37 }]}
      />,
    );
    const cells = screen.getAllByRole("cell");
    expect(cells.map((cell) => cell.textContent)).toEqual([
      expect.stringContaining("meta-budget-jan"),
      expect.stringContaining("1,240"),
      expect.stringContaining("812"),
      expect.stringContaining("37"),
    ]);
  });

  it("tells no adverts yet from counts that could not be read", () => {
    const { rerender } = render(<AdvertReportSection adverts={[]} />);
    expect(screen.getByText("Nobody has created an account from an advert yet.")).toBeDefined();
    rerender(<AdvertReportSection adverts={null} />);
    expect(
      screen.getByText("We could not load the counts. Reload the page to try again."),
    ).toBeDefined();
  });
});

import { LIVING_COSTS_HELP } from "@flump/copy/livingCosts";
import { getLearnGuide } from "@repo/ui/learn";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { LivingCostsHelp } from "./LivingCostsHelp";

// The shared setup stubs the router's link; where the guide link goes is the behaviour under test.
vi.unmock("react-router");

describe("LivingCostsHelp", () => {
  it("says the signed words and nothing else", () => {
    const { container } = render(<LivingCostsHelp />, { wrapper: MemoryRouter });
    expect(container.textContent).toBe(
      "Help with living costs" +
        "GOV.UK has pages on benefits and help with bills. Flump does not check who can get them. " +
        "Some help is different in Scotland, Wales and Northern Ireland." +
        "Find a benefits calculator on GOV.UK (opens in a new tab)" +
        "Read about Council Tax Reduction on GOV.UK (opens in a new tab)" +
        "Read the guide: Help with living costs",
    );
  });

  it("names the guide by the guide's own title", () => {
    const { title, guide } = LIVING_COSTS_HELP;
    expect(getLearnGuide(guide.slug).title).toBe(title);
    expect(guide.label).toBe(`Read the guide: ${title}`);
  });

  it("opens GOV.UK's pages in a new tab and the guide in Flump", () => {
    render(<LivingCostsHelp />, { wrapper: MemoryRouter });
    expect(
      screen
        .getAllByRole("link")
        .map((link) => [
          link.getAttribute("href"),
          link.getAttribute("target"),
          link.getAttribute("rel"),
        ]),
    ).toEqual([
      ["https://www.gov.uk/benefits-calculators", "_blank", "noopener noreferrer"],
      ["https://www.gov.uk/apply-council-tax-reduction", "_blank", "noopener noreferrer"],
      ["/learn/help-with-living-costs", null, null],
    ]);
  });
});

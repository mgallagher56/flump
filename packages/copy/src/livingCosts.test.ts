import { describe, expect, it } from "vite-plus/test";
import { LIVING_COSTS_HELP } from "./livingCosts.js";

// Fixed wording (copy guide 7.3): signed by fable-decider, and changed by the owner only.
describe("the Help with living costs note", () => {
  it("keeps the signed words and links", () => {
    expect(LIVING_COSTS_HELP).toEqual({
      title: "Help with living costs",
      lead: "GOV.UK has pages on benefits and help with bills. Flump does not check who can get them.",
      nations: "Some help is different in Scotland, Wales and Northern Ireland.",
      links: [
        {
          label: "Find a benefits calculator on GOV.UK",
          url: "https://www.gov.uk/benefits-calculators",
        },
        {
          label: "Read about Council Tax Reduction on GOV.UK",
          url: "https://www.gov.uk/apply-council-tax-reduction",
        },
      ],
      guide: { label: "Read the guide: Help with living costs", slug: "help-with-living-costs" },
    });
  });

  it("names no other service, no amount and no debt", () => {
    const words = JSON.stringify(LIVING_COSTS_HELP);
    expect(words).not.toMatch(
      /£|\d|MoneyHelper|Turn2us|entitledto|Policy in Practice|debt|entitled/i,
    );
    for (const { url } of LIVING_COSTS_HELP.links) {
      expect(new URL(url).host).toBe("www.gov.uk");
    }
  });
});

import { render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { getLearnGuide, LEARN_GUIDES, LEARN_NOTICE } from "../learnGuides";
import { LearnGuide } from "./LearnGuide";

describe("LearnGuide", () => {
  it("gives each section an h2 with its paragraphs and list", () => {
    const guide = getLearnGuide("understanding-mortgages");
    render(<LearnGuide guide={guide} />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, guide.sections.length)).toEqual(guide.sections.map((s) => s.heading));
    const rates = screen.getByRole("region", { name: "Fixed, tracker and variable rates" });
    expect(within(rates).getAllByRole("listitem")).toHaveLength(4);
    expect(within(rates).getByText(/^Tracker: the rate follows/)).toBeTruthy();
  });

  it("links the topic's calculators by their catalogue names, through the app's link", () => {
    const seen: Array<string> = [];
    render(
      <LearnGuide
        guide={getLearnGuide("costs-that-build-up")}
        renderLink={(href, className, children) => {
          seen.push(href);
          return (
            <a className={className} data-router="" href={href}>
              {children}
            </a>
          );
        }}
      />,
    );
    expect(seen).toEqual([
      "/tools/uk-debt-snowball-vs-avalanche-calculator",
      "/tools/overdraft-cost-and-payoff-calculator",
      "/tools/0-percent-balance-transfer-payoff-calculator",
      "/learn/help",
    ]);
    const calculators = screen.getByRole("region", { name: "Calculators for this topic" });
    expect(
      within(calculators)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual([
      "Debt payoff methods compared",
      "Overdraft interest cost calculator",
      "When a 0% balance transfer ends",
    ]);
  });

  it("leaves out the calculators while that area is not open to the reader", () => {
    render(<LearnGuide guide={getLearnGuide("costs-that-build-up")} showCalculators={false} />);
    expect(screen.queryByRole("region", { name: "Calculators for this topic" })).toBeNull();
    expect(
      screen.queryAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/tools")),
    ).toHaveLength(0);
  });

  it("shows no calculators block when a guide has none", () => {
    render(<LearnGuide guide={getLearnGuide("understanding-savings")} />);
    expect(screen.queryByRole("region", { name: "Calculators for this topic" })).toBeNull();
  });

  it("shows the fixed MoneyHelper debt line on the debt guide only", () => {
    const { unmount } = render(<LearnGuide guide={getLearnGuide("understanding-debt")} />);
    expect(screen.getByRole("complementary", { name: "Debt advice" }).textContent).toContain(
      "Free, impartial debt help is available from",
    );
    unmount();
    render(<LearnGuide guide={getLearnGuide("money-habits")} />);
    expect(screen.queryByRole("complementary", { name: "Debt advice" })).toBeNull();
  });

  it("shows the fixed pension line and the GOV.UK links, each opening in a new tab", () => {
    render(<LearnGuide guide={getLearnGuide("understanding-pensions")} />);
    expect(
      screen.getByText(/MoneyHelper offers free, impartial guidance on pensions/),
    ).toBeTruthy();
    const gov = screen.getByRole("region", { name: "Government services" });
    const anchors = within(gov).getAllByRole("link");
    expect(anchors.map((a) => [a.getAttribute("href"), a.getAttribute("target")])).toEqual([
      ["https://www.gov.uk/check-state-pension", "_blank"],
      ["https://www.gov.uk/find-pension-contact-details", "_blank"],
    ]);
    expect(anchors[0]?.textContent).toContain("(opens in a new tab)");
  });

  it("ends every guide with the guidance notice and the month it was checked, in server HTML", () => {
    for (const guide of LEARN_GUIDES) {
      const html = renderToStaticMarkup(<LearnGuide guide={guide} />);
      expect(html).toContain(`${LEARN_NOTICE} Rules and figures checked ${guide.checked}.`);
      expect(html).toContain(guide.sections.at(-1)?.body[0]?.replaceAll("'", "&#x27;"));
    }
  });

  it("links the help page at the foot of every guide, the same on each", () => {
    for (const guide of LEARN_GUIDES) {
      const { unmount } = render(<LearnGuide guide={guide} />);
      const link = screen.getByRole("link", { name: "Where to get help with money" });
      expect(link.getAttribute("href")).toBe("/learn/help");
      unmount();
    }
  });
});

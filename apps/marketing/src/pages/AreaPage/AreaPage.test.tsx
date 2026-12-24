import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { ThemeProvider } from "../../context/ThemeContext";
import { MONEY_AREAS } from "../../utils/featureAreas";
import type { MoneyArea } from "../../utils/featureAreas";
import { loadLateParts } from "../../utils/pageChunk";
import { AreaPage } from "./AreaPage";

// The page shows its late parts once they have loaded; the server loads them before it renders.
beforeAll(async () => {
  await loadLateParts();
});

const renderArea = (area: MoneyArea) =>
  render(
    <HelmetProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={[area.path]}>
          <AreaPage area={area.key} />
        </MemoryRouter>
      </ThemeProvider>
    </HelmetProvider>,
  );

const main = () => screen.getByRole("main");

describe.each(MONEY_AREAS.map((area) => [area.name, area] as const))("AreaPage: %s", (_, area) => {
  it("leads with the area name, the h1, the lead and one call to action", () => {
    renderArea(area);
    const heroBlock = screen.getByTestId("feature-hero");
    // No small label above the h1 on any area page (design review, 22 Dec 2026).
    expect(within(heroBlock).queryByText(area.name, { selector: "p" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: area.h1 })).toBeDefined();
    expect(within(heroBlock).getByText(area.lead)).toBeDefined();
    const ctas = Array.from(heroBlock.querySelectorAll("[data-lit-ctas] a"));
    expect(ctas.map((a) => a.textContent)).toEqual(["Get started"]);
    expect(ctas[0]?.getAttribute("href")).toMatch(/\/signup$/);
    expect(ctas[0]?.getAttribute("data-variant")).toBe("primary");
    expect(heroBlock.textContent).not.toMatch(/request an invite/i);
    expectPageRules(heroBlock, { projectionNotices: 0 });
    expectPageRules(screen.getByTestId("feature-final-cta"), { projectionNotices: 0 });
  });

  it("keeps the bubbles beside the More detail heading, not behind it", () => {
    renderArea(area);
    const band = document.getElementById("more-detail");
    expect(band?.querySelector("[data-bubble-field]")?.className).toContain(
      "[&_>_span:nth-child(2)]:d_none",
    );
  });

  it("shows three facts, the deeper tools, then the five areas with this one marked", () => {
    renderArea(area);
    const headings = within(main())
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(headings).toContain("What you see");
    expect(headings.indexOf("What you see")).toBeLessThan(
      headings.indexOf("More detail when you want it"),
    );
    expect(headings.indexOf("More detail when you want it")).toBeLessThan(
      headings.indexOf("Part of one picture"),
    );
    // Each fact is a short title and one line (owner feedback, 20 Dec 2026).
    const seeBand = within(
      screen.getByRole("heading", { level: 2, name: "What you see" }).closest("section") ??
        document.body,
    );
    for (const fact of area.facts) {
      expect(seeBand.getByRole("heading", { level: 3, name: fact.title })).toBeDefined();
      expect(seeBand.getByText(fact.text)).toBeDefined();
    }
    expect(within(main()).queryByText(/You are here|on your Home page/)).toBeNull();
    for (const item of area.depth) {
      expect(screen.getByText(item)).toBeDefined();
    }
    const strip = screen.getByTestId("area-strip");
    expect(within(strip).getByRole("link", { current: "page" }).getAttribute("href")).toBe(
      area.path,
    );
  });

  it("links to no calculator page and no old address", () => {
    const { container } = renderArea(area);
    expect(container.querySelector('a[href^="/mcp"], a[href^="/tools"]')).toBeNull();
    expect(within(main()).queryByRole("link", { name: /read more/i })).toBeNull();
  });
});

const byKey = (key: MoneyArea["key"]) => MONEY_AREAS.find((a) => a.key === key) as MoneyArea;

describe("AreaPage samples (D6)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the sample dashboard on Accounts and breathing room on Budget", () => {
    const { unmount } = renderArea(byKey("accounts"));
    expect(document.getElementById("feature-dashboard-preview")).not.toBeNull();
    unmount();
    renderArea(byKey("budget"));
    expect(document.getElementById("feature-breathing-room-preview")).not.toBeNull();
  });

  it("puts the kept calculators on Pay and on Debt and borrowing only, after the area strip (D9)", () => {
    for (const area of MONEY_AREAS) {
      const { unmount } = renderArea(area);
      const headings = within(main())
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent);
      const tryIt = headings.indexOf("Try it with your own numbers");
      if (area.key === "pay" || area.key === "debt-and-borrowing") {
        expect(tryIt, area.key).toBeGreaterThan(headings.indexOf("Part of one picture"));
      } else {
        expect(tryIt, area.key).toBe(-1);
      }
      unmount();
    }
  });

  it("adds the Retirement plan to Savings and retirement, with the MoneyHelper line word for word (D10)", () => {
    renderArea(byKey("savings-and-pension"));
    const section = screen.getByRole("region", { name: "Retirement plan" });
    // Under the facts in "What you see", not in a band of its own.
    expect(section.closest("#what-you-see")).not.toBeNull();
    expect(section.id).toBe("retirement");
    expect(
      within(section).getByText(
        /^Set a target and see an estimate of your yearly income in retirement/,
      ),
    ).toBeDefined();
    expect(section.textContent).toContain(
      "MoneyHelper offers free guidance on pensions, backed by the government.",
    );
    expect(
      within(section).getByRole("link", { name: /Pension guidance from MoneyHelper/ }),
    ).toBeDefined();
    expect(section.textContent).not.toMatch(/forecast|will have|should/i);
  });

  it("carries the MoneyHelper debt line on Debt and borrowing only (D10)", () => {
    const { unmount } = renderArea(byKey("debt-and-borrowing"));
    expect(screen.getByRole("complementary", { name: "Debt advice" }).textContent).toContain(
      "Free debt help is available from",
    );
    unmount();
    renderArea(byKey("budget"));
    expect(screen.queryByRole("complementary", { name: "Debt advice" })).toBeNull();
  });

  it.each([
    ["accounts", "feature-dashboard-preview"],
    ["debt-and-borrowing", "feature-debt-borrowing-preview"],
  ] as const)("shows its own sample preview on %s (S8), with the household switch", (key, id) => {
    renderArea(byKey(key));
    expect(screen.getByRole("heading", { name: "See it with sample figures" })).toBeDefined();
    expect(document.getElementById(id)).not.toBeNull();
    const homeowner = screen.getByRole("button", { name: "Paying a mortgage" });
    fireEvent.click(homeowner);
    expect(homeowner.getAttribute("aria-pressed")).toBe("true");
  });

  // Owner feedback, 20 Dec 2026: no switch on Budget or Savings and retirement, where renting
  // or a mortgage does not change the sample, and no "sample figures" caption under any sample.
  it.each([
    ["budget", "feature-breathing-room-preview"],
    ["savings-and-pension", "feature-savings-pension-preview"],
  ] as const)("shows %s's sample with no household switch", (key, id) => {
    renderArea(byKey(key));
    expect(document.getElementById(id)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Paying a mortgage" })).toBeNull();
    expect(screen.getByText("Sample figures for an example household.")).toBeDefined();
  });

  it.each(["accounts", "budget", "savings-and-pension", "debt-and-borrowing"] as const)(
    "puts no caption under %s's sample frame",
    (key) => {
      renderArea(byKey(key));
      expect(document.getElementById("see-it")?.querySelector("figcaption")).toBeNull();
      expect(screen.queryByText("Example household. These are sample figures.")).toBeNull();
    },
  );

  // The approved Pay and Debt and borrowing prototypes: bands alternate card and canvas after the
  // canvas hero, a band with figures (the sample, the calculators) stays on the canvas, and the
  // close is a card band (after "Try it", or the other tone from the band before it). Worked by
  // hand from each page's band order:
  //   Accounts, Budget: what-you-see card, see-it canvas, charts card, more-detail canvas, one-picture card, close canvas
  //   Pay (no sample): what-you-see card, charts canvas, more-detail card, one-picture canvas, try-it canvas, close card
  //   Savings and retirement (charts switched off): card, see-it canvas, more-detail card, one-picture canvas, close card
  //   Debt and borrowing: card, see-it canvas, charts card, more-detail canvas, one-picture card, try-it canvas, close card
  it.each([
    ["accounts", ["card", "canvas", "card", "canvas", "card", "canvas"]],
    ["budget", ["card", "canvas", "card", "canvas", "card", "canvas"]],
    ["pay", ["card", "canvas", "card", "canvas", "canvas", "card"]],
    ["savings-and-pension", ["card", "canvas", "card", "canvas", "card"]],
    ["debt-and-borrowing", ["card", "canvas", "card", "canvas", "card", "canvas", "card"]],
  ])("alternates the band tones on %s", (key, tones) => {
    const area = MONEY_AREAS.find((a) => a.key === key) as MoneyArea;
    const { container } = renderArea(area);
    const bands = [...container.querySelectorAll("main > [data-tone-band]")];
    expect(bands.map((band) => band.getAttribute("data-tone-band"))).toEqual(tones);
    for (const id of ["see-it", "try-it"]) {
      const band = container.querySelector(`#${id}`);
      if (band) {
        expect(band.getAttribute("data-tone-band")).toBe("canvas");
      }
    }
  });

  it.each([
    [["allowances"]],
    [["retirementSpendingByAge"]],
    [["allowances", "retirementSpendingByAge"]],
  ])("alternates the band tones on Savings and retirement with charts for %s", (open) => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", open);
    const { container } = renderArea(byKey("savings-and-pension"));
    const bands = [...container.querySelectorAll("main > [data-tone-band]")];
    expect(bands.map((band) => band.getAttribute("data-tone-band"))).toEqual([
      "card",
      "canvas",
      "card",
      "canvas",
      "card",
      "canvas",
    ]);
    expect(bands[2]?.id).toBe("charts");
    expect(bands[2]?.querySelectorAll("h3")).toHaveLength(open.length);
  });

  it("shows a sample on every area page, so no page needs a stand-in scene", () => {
    for (const area of MONEY_AREAS) {
      const { unmount } = renderArea(area);
      if (area.key !== "pay") {
        expect(screen.getByRole("heading", { name: "See it with sample figures" })).toBeDefined();
      }
      unmount();
    }
  });
});

describe("AreaPage More detail groups", () => {
  it("splits Income's More detail into PAYE and self-employed, and keeps the others in one list", () => {
    const income = MONEY_AREAS.find((area) => area.key === "pay");
    const debt = MONEY_AREAS.find((area) => area.key === "debt-and-borrowing");
    if (!income || !debt) {
      throw new Error("Income and Debt and borrowing are areas.");
    }
    const { unmount } = renderArea(income);
    const paye = within(screen.getByRole("region", { name: "PAYE" }));
    expect(paye.getByText("Scottish Income Tax rates")).toBeDefined();
    const selfEmployed = within(screen.getByRole("region", { name: "Self-employed" }));
    expect(selfEmployed.getByText("Payments on account")).toBeDefined();
    expect(selfEmployed.queryByText("Scottish Income Tax rates")).toBeNull();
    unmount();
    renderArea(debt);
    expect(screen.queryByRole("region", { name: "PAYE" })).toBeNull();
    // Not only for people with a mortgage (owner feedback, 20 Dec 2026): one mortgage item of three.
    expect(debt.depth.filter((item) => /mortgage/i.test(item))).toHaveLength(1);
  });
});

describe("AreaPage sample household", () => {
  it("starts on the homeowner, the household the set pieces show, so one page has one example", () => {
    const savings = MONEY_AREAS.find((area) => area.sample === "savings-pension");
    if (!savings) {
      throw new Error("No area shows the savings sample.");
    }
    renderArea(savings);
    // The homeowner's workplace pension is 21,000 (the renter's is 31,000), as in the set piece.
    const band = screen
      .getByRole("heading", { name: "See it with sample figures" })
      .closest("section");
    expect(within(band ?? document.body).getByText("£21,000")).toBeDefined();
    expect(within(band ?? document.body).queryByText("£31,000")).toBeNull();
  });
});

describe("AreaPage What you see layout", () => {
  it("puts Pay's set piece above its three cards, and the other areas' beside them", () => {
    for (const area of MONEY_AREAS) {
      const { container, unmount } = renderArea(area);
      const band = within(htmlBand(container.querySelector("#what-you-see")));
      const piece = band.getByTestId("area-set-piece");
      const firstFact = band.getAllByRole("heading", { level: 3 })[0];
      const layout = piece.parentElement?.getAttribute("data-layout");
      // DOCUMENT_POSITION_FOLLOWING (4): the cards come after the set piece.
      const cardsAfter =
        firstFact !== undefined && (piece.compareDocumentPosition(firstFact) & 4) === 4;
      expect([area.key, layout, cardsAfter]).toEqual(
        area.key === "pay" ? ["pay", "stacked", true] : [area.key, "split", false],
      );
      unmount();
    }
  });
});

const htmlBand = (found: Element | null): HTMLElement => {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected the What you see band");
  }
  return found;
};

describe("AreaPage whatever is open to everyone (rollout flags)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the page as launched, with no tag, while its area is closed (owner, 24 Dec 2026)", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", []);
    renderArea(byKey("accounts"));
    const hero = within(screen.getByTestId("feature-hero"));
    expect(hero.getByRole("link", { name: "Get started" })).toBeDefined();
    expect(screen.getByTestId("feature-hero").textContent).not.toMatch(/coming soon/i);
  });
});

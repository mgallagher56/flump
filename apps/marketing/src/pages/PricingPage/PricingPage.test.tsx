import { expectPageRules } from "@repo/ui/testing";
import { TOOL_CATALOGUE } from "@repo/ui/tools";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { tiltLight } from "../../components/TiltLight/TiltLight.styles";
import {
  FREE_PLAN_FEATURES,
  FREE_STATEMENT,
  PLUS_STATEMENT,
  PLUS_TERMS_NOTE,
  PLUS_WHERE_NOTE,
  PricingPage,
} from "./PricingPage";
import { planBand } from "./PricingPage.styles";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

const renderPage = (props: { plusOpen?: boolean } = {}) =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <PricingPage {...props} />
      </MemoryRouter>
    </HelmetProvider>,
  );

/** Both plans' ticked lines with Flump Plus and these areas on for everyone. */
function itemsWith(...areas: Array<string>) {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus", ...areas]);
  const { container, unmount } = renderPage();
  const [free, plus] = ["free", "plus"].map((plan) =>
    within(htmlElement(container.querySelector(`[data-plan="${plan}"]`)))
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  );
  unmount();
  return { free, plus };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PricingPage (D10 b)", () => {
  it("states one pricing position: Flump is free to use, with no beta, price or paid plan", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Pricing" })).toBeDefined();
    expect(FREE_STATEMENT).toBe("Flump is free to use.");
    expect(screen.getByText(FREE_STATEMENT)).toBeDefined();
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/not been announced|Free today|free, invite-only/i);
    expect(text).not.toMatch(/\bbeta\b|testing/i);
    // "Free" is only "free to use" and the plan's price, never "free forever" or a free trial.
    const main = within(screen.getByRole("main"));
    expect(main.getAllByText(/\bfree\b/i).map((el) => el.textContent)).toEqual([
      "Flump is free to use.",
      "Free",
    ]);
  });

  it("shows one plan, Flump, at the price Free, until Flump Plus is open to everyone", () => {
    const { container } = renderPage();
    const plans = Array.from(container.querySelectorAll("[data-plan]"));
    expect(plans.map((p) => p.getAttribute("data-plan"))).toEqual(["free"]);
    expect(within(htmlElement(plans[0])).getByRole("heading", { name: "Flump" })).toBeDefined();
    expect(within(htmlElement(plans[0])).getByText("Free")).toBeDefined();
    expect(container.textContent).not.toMatch(/Flump Plus|Paid plan/);
  });

  it("names no price and has no billing toggle until Flump Plus is open", () => {
    const { container } = renderPage();
    expect(screen.queryByRole("switch")).toBeNull();
    const text = container.textContent ?? "";
    expect(text).not.toContain("£");
    expect(text).not.toMatch(/per month|per year|billed annually|Example figure only/i);
  });

  it("reads whether Plus is open from the build's open areas when not told", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    const { container } = renderPage();
    expect(container.querySelector('[data-plan="plus"]')).not.toBeNull();
  });

  it("offers Get started as its one button", () => {
    renderPage();
    const main = screen.getByRole("main");
    const plan = htmlElement(main.querySelector('[data-plan="free"]'));
    expect(
      within(plan)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Get started"]);
    const preview = within(plan).getByRole("link", { name: "Get started" });
    expect(preview.getAttribute("href")).toMatch(/\/signup$/);
    expect(preview.getAttribute("data-variant")).toBe("primary");
    expect(within(main).getAllByRole("link", { name: "Get started" })).toHaveLength(1);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("lists the five areas by the app's names, claims only shipped features and promises no bank feed", () => {
    const { container } = renderPage();
    const items = within(htmlElement(container.querySelector('[data-plan="free"]'))).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.textContent)).toEqual([...FREE_PLAN_FEATURES]);
    expect(items[0]?.textContent).toBe(
      "All five areas of the Flump app: accounts, budget, income, savings and retirement, and debt and borrowing",
    );
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/CSV|auto-categorisation|FCA|real-time|trial|Pro\b|No credit card/i);
    expect(text).not.toMatch(/bank connection|bank feed|coming soon|planned/i);
    // No calculator is listed: the marketing site has none of its own (D9).
    for (const tool of TOOL_CATALOGUE) {
      expect(screen.queryByText(tool.title)).toBeNull();
    }
  });

  it("names Group expenses, always free, only while its area is open to everyone", () => {
    const line =
      "Group expenses: keep track of what a group spends and who owes what. Always free to use";
    // The list was not read, then read with the area closed.
    const unread = renderPage();
    expect(unread.container.textContent).not.toMatch(/Group expenses/);
    unread.unmount();
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    const closed = renderPage();
    expect(closed.container.textContent).not.toMatch(/Group expenses/);
    closed.unmount();

    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "splitCosts"]);
    const onePlan = renderPage();
    expect(within(onePlan.container).getAllByText(line)).toHaveLength(1);
    onePlan.unmount();
    const { container } = renderPage({ plusOpen: true });
    const free = within(htmlElement(container.querySelector('[data-plan="free"]')));
    expect(free.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      ...FREE_PLAN_FEATURES,
      line,
      "Up to 3 invoices a month and 20 receipts a tax year",
    ]);
  });

  it("names the plan for two, its prices and its refund, only while it is on sale to everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    const single = renderPage();
    expect(single.container.textContent).toContain(PLUS_TERMS_NOTE);
    expect(single.container.textContent).not.toMatch(/two|£7\.49|£64\.99/);
    single.unmount();

    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus", "plusForTwo"]);
    const { container } = renderPage();
    const plus = htmlElement(container.querySelector('[data-plan="plus"]'));
    const forTwo = within(plus).getByRole("heading", { level: 3, name: "For two people" });
    expect(
      Array.from(htmlElement(forTwo.parentElement).querySelectorAll("p")).map((p) => p.textContent),
    ).toEqual([
      "£7.49 a month",
      "£64.99 a year",
      "One person pays. Each has their own account, and neither sees the other's.",
    ]);
    expect(within(plus).getByText(PLUS_TERMS_NOTE)).toBeDefined();
    expect(plus.textContent).toContain(
      `If you move from a plan for one to a plan for two, you can change your mind within 14 days of moving and get a full refund of what you paid to move.`,
    );
  });

  it("has no FCA or Open Banking claim in title or meta", async () => {
    renderPage();
    await waitFor(() => expect(document.title).toContain("Pricing"));
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content");
    expect(document.title).not.toMatch(/FCA|Open Banking|Pro/);
    expect(description).not.toMatch(/FCA|Open Banking|trial/i);
    expect(description).toBe(
      "Flump is free to use, with accounts, budget, income, savings and retirement, and debt and borrowing in one place.",
    );
  });

  describe("once Flump Plus is open to everyone", () => {
    it("puts the free plan, Flump, first and Flump Plus second", () => {
      const { container } = renderPage({ plusOpen: true });
      expect(screen.getByText(PLUS_STATEMENT)).toBeDefined();
      const plans = Array.from(container.querySelectorAll("[data-plan]"));
      expect(plans.map((p) => p.getAttribute("data-plan"))).toEqual(["free", "plus"]);
      const free = htmlElement(plans[0]);
      expect(within(free).getByRole("heading", { name: "Flump" })).toBeDefined();
      expect(within(free).getByText("Free")).toBeDefined();
      expect(
        within(free).getByText("Up to 3 invoices a month and 20 receipts a tax year"),
      ).toBeDefined();
      expect(container.textContent).not.toMatch(/free during the beta/i);
    });

    it("lists Plus's two prices and its terms in brief, with one button that signs up and goes on to the order", () => {
      const { container } = renderPage({ plusOpen: true });
      const plus = htmlElement(container.querySelector('[data-plan="plus"]'));
      expect(within(plus).getByRole("heading", { name: "Flump Plus" })).toBeDefined();
      const rows = Array.from(plus.querySelectorAll("dl > div")).map((row) => [
        row.querySelector("dt")?.textContent,
        row.querySelector("dd")?.textContent,
      ]);
      expect(rows).toEqual([
        ["Monthly", "£4.99 a month"],
        ["Annual", "£44.99 a year"],
      ]);
      expect(within(plus).getByText(PLUS_TERMS_NOTE)).toBeDefined();
      expect(within(plus).getByText(PLUS_WHERE_NOTE)).toBeDefined();
      expect(within(plus).queryByRole("button")).toBeNull();
      const links = within(plus).getAllByRole("link");
      expect(links.map((a) => a.textContent)).toEqual(["Get Flump Plus"]);
      // The web app's sign-up knows `plan=plus` (apps/web signup._index.test.ts).
      expect(links[0]?.getAttribute("href")).toMatch(/\/signup\?plan=plus$/);
      expect(links[0]?.getAttribute("data-variant")).toBe("primary");
      const start = screen.getByRole("main").querySelector('[data-plan="free"] a');
      expect(start?.getAttribute("href")).toMatch(/\/signup$/);
      expect(start?.getAttribute("data-variant")).toBe("outline");
      expectPageRules(screen.getByRole("main"), { projectionNotices: 0 });
      expect(screen.queryByRole("switch")).toBeNull();
    });

    it("names Connect AI only while its own area is open, and never a bank connection", () => {
      vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
      const closed = renderPage({ plusOpen: true });
      const plusClosedAi = htmlElement(closed.container.querySelector('[data-plan="plus"]'));
      expect(plusClosedAi.textContent).not.toMatch(/Connect AI/);
      closed.unmount();

      vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus", "connectAi"]);
      const { container } = renderPage({ plusOpen: true });
      const plus = htmlElement(container.querySelector('[data-plan="plus"]'));
      expect(
        within(plus)
          .getAllByRole("listitem")
          .map((li) => li.textContent),
      ).toEqual([
        "Everything in Flump",
        "Connect AI: ask Claude, ChatGPT or another AI assistant about the figures you have saved",
        "No limit on invoices or receipts",
      ]);
      expect(container.textContent).not.toMatch(/bank connection|bank feed|trial|No credit card/i);
    });

    it("names charts, saved plans and the order of goals, each only while everyone can use it", () => {
      const charts = "Your own charts on Home: add more kinds and choose what each one counts";
      const plans = "Up to 100 saved plans";
      const onePlan =
        "One saved plan: set a change beside your own figures and see the next two years";
      const goals = "Keep your goals in the order you choose";
      const start = "Everything in Flump";
      const end = "No limit on invoices or receipts";

      expect(itemsWith().plus).toEqual([start, end]);
      expect(itemsWith().free).not.toContain(onePlan);
      expect(itemsWith("homeCharts").plus).toEqual([start, charts, end]);
      expect(itemsWith("plans").plus).toEqual([start, plans, end]);
      expect(itemsWith("plans").free).toContain(onePlan);
      // The order is kept on Year plan, so one switch without the other shows nothing.
      expect(itemsWith("goalsInOrder").plus).toEqual([start, end]);
      expect(itemsWith("yearPlan").plus).toEqual([start, end]);
      expect(itemsWith("homeCharts", "plans", "goalsInOrder", "yearPlan").plus).toEqual([
        start,
        charts,
        plans,
        goals,
        end,
      ]);
    });

    it("names one plan and no saved plan limit while Flump Plus is closed", () => {
      vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["homeCharts", "plans", "goalsInOrder", "yearPlan"]);
      const { container } = renderPage();
      expect(container.querySelector("[data-plan='plus']")).toBeNull();
      expect(container.textContent).not.toMatch(/saved plan|your own charts/i);
    });

    it("says the prices in the meta description", async () => {
      renderPage({ plusOpen: true });
      await waitFor(() =>
        expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
          "Flump is free to use. Flump Plus costs £4.99 a month or £44.99 a year.",
        ),
      );
    });
  });

  it("puts no picture, tilt or counting figure near the price, and keeps the bubbles to the band's edges (the approved prototype)", () => {
    const { container } = renderPage();
    const band = htmlElement(container.querySelector("#plans"));
    expect(band.querySelector("svg[data-scene], img, figure")).toBeNull();
    expect(band.querySelector("[data-count]")).toBeNull();
    // The tilt's own transform class, which only a tilting card carries.
    const tiltClass = tiltLight.split(" ").find((c) => c.startsWith("trf_perspective")) as string;
    expect(tiltClass).toBeDefined();
    const tilting = [...band.querySelectorAll("*")].filter((el) =>
      (el.getAttribute("class") ?? "").split(" ").includes(tiltClass),
    );
    expect(tilting).toHaveLength(0);
    // One field, layout c, hidden under 64rem where the card fills the width.
    const fields = band.querySelectorAll("[data-bubble-field]");
    expect([...fields].map((f) => f.getAttribute("data-bubble-field"))).toEqual(["c"]);
    expect(band.className).toContain(planBand);
    expect(container.querySelector("canvas")).toBeNull();
  });
});

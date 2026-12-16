import { BUSINESS_DETAILS, formatPrice } from "@flump/business-details";
import { expectPageRules } from "@repo/ui/testing";
import { TOOL_CATALOGUE } from "@repo/ui/tools";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { tiltLight } from "../../components/TiltLight/TiltLight.styles";
import { PRICE_NOT_SET } from "../../utils/pricing";
import { BETA_FEATURES, BETA_STATEMENT, PricingPage } from "./PricingPage";
import { planBand } from "./PricingPage.styles";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <PricingPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

afterEach(() => {
  vi.unstubAllEnvs();
});

const placeholderFigures = [
  formatPrice(BUSINESS_DETAILS.price.value.monthly),
  formatPrice(BUSINESS_DETAILS.price.value.annual),
  "£4.99",
];

describe("PricingPage (D10 b)", () => {
  it("states one pricing position: free during the beta, nothing charged, price not set", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Pricing" })).toBeDefined();
    expect(screen.getByText(BETA_STATEMENT)).toBeDefined();
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/not been announced|Free today|free, invite-only/i);
    // "Free" only ever appears as "free during the beta" (ruling 4).
    for (const match of text.matchAll(/free[^.]*/gi)) {
      expect(match[0]).toMatch(/free during the beta/i);
    }
  });

  it("puts the beta plan first and the paid plan as one quiet card", () => {
    const { container } = renderPage();
    const plans = Array.from(container.querySelectorAll("[data-plan]"));
    expect(plans.map((p) => p.getAttribute("data-plan"))).toEqual(["beta", "paid"]);
    expect(
      within(htmlElement(plans[0])).getByRole("heading", { name: "Free during the beta" }),
    ).toBeDefined();
    expect(within(htmlElement(plans[0])).queryByText("Beta")).toBeNull();
    expect(within(htmlElement(plans[1])).getByText(PRICE_NOT_SET)).toBeDefined();
    expect(within(htmlElement(plans[1])).queryByRole("button")).toBeNull();
    expect(within(htmlElement(plans[1])).queryByRole("link")).toBeNull();
  });

  it("has no billing toggle and no example price anywhere", () => {
    const { container } = renderPage();
    expect(screen.queryByRole("switch")).toBeNull();
    const text = container.textContent ?? "";
    for (const figure of placeholderFigures) {
      expect(text).not.toContain(figure);
    }
    expect(text).not.toMatch(/per month|per year|billed annually|Example figure only/i);
  });

  it("offers the interactive preview as its one primary button, then the sign-in line, and no invite request", () => {
    renderPage();
    const main = screen.getByRole("main");
    const plan = htmlElement(main.querySelector('[data-plan="beta"]'));
    expect(
      within(plan)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Interactive preview", "Sign in"]);
    const preview = within(plan).getByRole("link", { name: "Interactive preview" });
    expect(preview.getAttribute("href")).toBe("/preview");
    expect(preview.getAttribute("data-variant")).toBe("primary");
    expect(within(plan).getByTestId("invite-sign-in").textContent).toBe(
      "Have an invite link? Sign in.",
    );
    expect(main.textContent).not.toMatch(/request an invite/i);
    expect(within(main).queryByText("Get started")).toBeNull();
    expect(main.querySelector('a[href$="/signUp"], a[href$="/signup"]')).toBeNull();
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("lists the five areas by the app's names, claims only shipped features and promises no bank feed", () => {
    const { container } = renderPage();
    const items = within(htmlElement(container.querySelector('[data-plan="beta"]'))).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.textContent)).toEqual([...BETA_FEATURES]);
    expect(items[0]?.textContent).toBe(
      "All five areas of the Flump app: accounts, budget, pay, savings and retirement, and debt and borrowing",
    );
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/CSV|auto-categorisation|FCA|real-time|trial|Pro\b|No credit card/i);
    expect(text).not.toMatch(/bank connection|bank feed|coming soon|planned/i);
    // No calculator is listed: the marketing site has none of its own (D9).
    for (const tool of TOOL_CATALOGUE) {
      expect(screen.queryByText(tool.title)).toBeNull();
    }
  });

  it("has no FCA or Open Banking claim in title or meta", async () => {
    renderPage();
    await waitFor(() => expect(document.title).toContain("Pricing"));
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content");
    expect(document.title).not.toMatch(/FCA|Open Banking|Pro/);
    expect(description).not.toMatch(/FCA|Open Banking|trial/i);
    expect(description).toMatch(/free during the beta/);
  });

  describe("launch state with the price not set", () => {
    it("renders the beta plan only", () => {
      vi.stubEnv("VITE_SHOW_PAID_PLAN", "false");
      const { container } = renderPage();
      expect(screen.queryByText("Paid plan")).toBeNull();
      expect(container.querySelectorAll("[data-plan]")).toHaveLength(1);
      expect(screen.getByRole("heading", { name: "Free during the beta" })).toBeDefined();
      expect(
        within(screen.getByRole("main")).getByRole("link", { name: "Interactive preview" }),
      ).toBeDefined();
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

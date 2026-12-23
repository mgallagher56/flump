import { BUSINESS_DETAILS } from "@flump/business-details";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { Footer } from "./Footer";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

const renderFooter = () =>
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );

describe("Footer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("links to the news form only when the mailing list is on for everyone", () => {
    renderFooter().unmount();
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay"]);
    const closed = renderFooter();
    expect(screen.queryByRole("link", { name: /news by email/i })).toBeNull();
    closed.unmount();
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "mailingList"]);
    renderFooter();
    expect(screen.getByRole("link", { name: /news by email/i }).getAttribute("href")).toMatch(
      /\/email\/news$/,
    );
  });

  it("is the dark contrast band with text.onContrast text (Midnight and Mint)", () => {
    const { container } = renderFooter();
    const footer = htmlElement(container.querySelector("footer"));
    expect(footer.className).toContain("bg-c_surface.contrast");
    expect(footer.className).toMatch(/c_text\.onContrast/);
  });

  it("contains no unverified security or regulatory claims", () => {
    const { container } = renderFooter();
    expect(container.textContent ?? "").not.toMatch(
      /256-bit AES|FCA AISP|regulated Open Banking|UK GDPR data policies/i,
    );
  });

  it("makes no regulatory, HMRC or advice claims", () => {
    const { container } = renderFooter();
    expect(container.textContent ?? "").not.toMatch(
      /Financial Conduct|authorised|HMRC|current tax years|Important information/i,
    );
  });

  it("uses the shared footer headings (brand h2, columns h3) with no skipped levels", () => {
    renderFooter();
    expect(screen.getByRole("heading", { level: 2, name: "Flump" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: "Product" })).toBeDefined();
    expect(screen.queryAllByRole("heading", { level: 4 })).toHaveLength(0);
  });

  it("links to the contact page, and to no invite request", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "Contact" }).getAttribute("href")).toBe("/contact");
    expect(screen.queryByText(/request an invite/i)).toBeNull();
    expect(document.querySelector('a[href*="#beta"]')).toBeNull();
  });

  it("links to no calculator page: the marketing site has none (D9)", () => {
    renderFooter();
    expect(document.querySelector('a[href^="/tools"]')).toBeNull();
    expect(screen.queryByRole("link", { name: /calculators/i })).toBeNull();
  });

  it("links the money guides in the web app, their one home", () => {
    renderFooter();
    const link = screen.getByRole("link", { name: "Money guides" });
    expect(link.getAttribute("href")).toMatch(/\/learn$/);
    expect(link.getAttribute("href")).not.toBe("/learn");
    const help = screen.getByRole("link", { name: "Where to get help with money" });
    expect(help.getAttribute("href")).toMatch(/^https?:.*\/learn\/help$/);
  });

  it("states the tagline as the brand line under the name", () => {
    const { container } = renderFooter();
    expect(container.querySelector("footer")?.textContent).toContain("Finance without the fog.");
  });

  it("credits the App Store and Google Play trademarks in its small print, on every page", () => {
    const { container } = renderFooter();
    expect(container.textContent).toContain("App Store is a service mark of Apple Inc.");
    expect(container.textContent).toContain(
      "Google Play and the Google Play logo are trademarks of Google LLC.",
    );
  });

  it("names its product column 'Product', not the brand again", () => {
    renderFooter();
    expect(screen.getByRole("heading", { name: "Product" })).toBeDefined();
  });

  it("links to no interactive preview (dropped, 20 Dec 2026) and never to /sandbox", () => {
    const { container } = renderFooter();
    expect(screen.queryByRole("link", { name: /preview/i })).toBeNull();
    expect(container.querySelector('a[href^="/preview"]')).toBeNull();
    expect(container.querySelector('a[href*="/sandbox"]')).toBeNull();
    expect(screen.queryByRole("link", { name: /sample data/i })).toBeNull();
  });

  it("lists the five areas, the AI connection and All features under Product (E42 S4; the approved features prototype)", () => {
    renderFooter();
    const product = screen.getByRole("navigation", { name: "Product" });
    const hrefs = Array.from(product.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs.slice(0, 7)).toEqual([
      "/features/accounts",
      "/features/budget",
      "/features/pay",
      "/features/savings-and-pension",
      "/features/debt-and-borrowing",
      "/features/ai-connection",
      "/features",
    ]);
    expect(product.querySelector('a[href="/features"]')?.textContent).toBe("All features");
    // The mobile app after the features (feature review, owner, 9 Dec 2026).
    expect(hrefs[7]).toBe("/mobile-app");
    expect(product.querySelector('a[href="/mobile-app"]')?.textContent).toBe("Mobile app");
    expect(document.querySelector('a[href^="/mcp"]')).toBeNull();
  });

  it("puts Security and privacy, How we check our figures, Contact and Sign in under Company", () => {
    renderFooter();
    const company = screen.getByRole("navigation", { name: "Company" });
    expect(Array.from(company.querySelectorAll("a")).map((a) => a.textContent)).toEqual([
      "Security and privacy",
      "How we check our figures",
      "Contact",
      expect.stringMatching(/^Sign in/),
    ]);
  });

  it("links the four legal pages under Legal, in the order of the shared list", () => {
    renderFooter();
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(
      Array.from(legal.querySelectorAll("a")).map((a) => [a.textContent, a.getAttribute("href")]),
    ).toEqual([
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
      ["Cookies and storage", "/cookies"],
      ["Accessibility", "/accessibility"],
    ]);
  });

  it("shows the business details as quiet text, with no warning colour or outline", () => {
    const { container } = renderFooter();
    expect(container.innerHTML).not.toMatch(/status-warning|status-danger|dashed/);
  });

  it("links to the security page", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "Security and privacy" }).getAttribute("href")).toBe(
      "/security",
    );
  });

  it("shows the company line and support email from the business details config", () => {
    const text = renderFooter().container.textContent ?? "";
    expect(text).toContain(BUSINESS_DETAILS.legalName.value);
    expect(text).toContain(
      `Registered in England and Wales, company number ${BUSINESS_DETAILS.companyNumber.value}`,
    );
    expect(text).toContain(BUSINESS_DETAILS.registeredOffice.value);
    const mail = screen.getByRole("link", { name: BUSINESS_DETAILS.supportEmail.value });
    expect(mail.getAttribute("href")).toBe(`mailto:${BUSINESS_DETAILS.supportEmail.value}`);
  });
});

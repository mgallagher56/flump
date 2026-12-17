import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vite-plus/test";
import { PREVIEW_PAGE_DESCRIPTION, PREVIEW_PAGE_TITLE, PreviewPage } from "./PreviewPage";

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
        <PreviewPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("PreviewPage", () => {
  it("renders page title and description", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: PREVIEW_PAGE_TITLE })).toBeDefined();
    expect(screen.getAllByText(PREVIEW_PAGE_DESCRIPTION).length).toBeGreaterThanOrEqual(1);
  });

  it("puts the hero, the moments and the close in that order, each a band of its own (the approved prototype)", () => {
    renderPage();
    const bands = Array.from(screen.getByRole("main").children);
    expect(bands.map((band) => band.getAttribute("data-testid") ?? band.id)).toEqual([
      "preview-hero",
      "preview-moment-dashboard",
      "preview-moment-checkin",
      "preview-moment-breathing-room",
      "preview-moment-savings-pension",
      "preview-moment-debt-borrowing",
      "get-started",
    ]);
    expect(
      within(htmlElement(bands[0])).getByRole("heading", { level: 1, name: PREVIEW_PAGE_TITLE }),
    ).toBeDefined();
  });

  it("renders every preview moment, so each area page's preview link lands on its sample", () => {
    renderPage();
    for (const id of [
      "dashboard",
      "checkin",
      "breathing-room",
      "savings-pension",
      "debt-borrowing",
    ]) {
      expect(screen.getByTestId(`preview-moment-${id}`).id).toBe(`preview-section-${id}`);
    }
    // The area pages link to these headings (utils/featureAreas.ts previewHref).
    expect(document.getElementById("preview-section-savings-pension-title")?.textContent).toBe(
      "Savings and retirement",
    );
    expect(document.getElementById("preview-section-debt-borrowing-title")?.textContent).toBe(
      "Debt and borrowing",
    );
  });

  it("renders example household frames with sample figures caption", () => {
    renderPage();
    const captions = screen.getAllByText("Example household. These are sample figures.");
    expect(captions.length).toBe(5);
  });

  it("closes with Sign in for people with an invite link, and no invite request", () => {
    renderPage();
    expect(
      screen.getByRole("heading", { level: 2, name: "Ready to see your own figures?" }),
    ).toBeDefined();
    const close = screen.getByTestId("feature-final-cta");
    const links = within(close).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["Sign in"]);
    expect(links[0]?.getAttribute("href")).toMatch(/\/login$/);
    expect(links[0]?.getAttribute("data-variant")).toBe("primary");
    expect(screen.getByRole("main").textContent).not.toMatch(/request an invite/i);
  });

  it("gives each section one visible h2, and the frames add no second heading", () => {
    renderPage();
    const sections = [
      ["preview-moment-dashboard", "Dashboard picture"],
      ["preview-moment-checkin", "Monthly check-in"],
      ["preview-moment-breathing-room", "What a change would do"],
      ["preview-moment-savings-pension", "Savings and retirement"],
      ["preview-moment-debt-borrowing", "Debt and borrowing"],
    ] as const;
    for (const [testId, heading] of sections) {
      const section = screen.getByTestId(testId);
      const h2 = screen.getByRole("heading", { level: 2, name: heading });
      expect(section.contains(h2)).toBe(true);
      expect(h2.className).not.toMatch(/sr-only/);
      // Heading, then description, then the frame.
      const frame = section.querySelector("figure");
      expect(frame).not.toBeNull();
      expect(
        h2.compareDocumentPosition(frame as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Check-in" })).toBeNull();
  });

  it("shows the check-in picture on wide screens only, and the close's card stack at every width", () => {
    renderPage();
    const checkIn = screen.getByTestId("preview-illustration-checkin");
    expect(checkIn.querySelector('svg[data-scene="check-in"]')).not.toBeNull();
    // Wide screens only: on a phone the picture would push the figures below it down (B10).
    expect(checkIn.className).toMatch(/d_none/);
    const close = screen.getByTestId("feature-final-cta");
    // The close's picture is prototype 10's gathered stack of six pieces (owner, 28 Nov 2026).
    expect(close.querySelectorAll("[data-close-picture] [data-close-piece]")).toHaveLength(6);
    expect(close.querySelector("[data-close-picture]")?.className).not.toMatch(/d_none/);
    expect(
      within(close).getByText(
        "Flump is free during the beta. Enter a few ballpark figures to see where you stand.",
      ),
    ).toBeDefined();
  });

  it("links each sample to the feature page that explains it, named for where it goes (E42 S6)", () => {
    renderPage();
    for (const [testId, name, href] of [
      ["preview-moment-dashboard", "About accounts and net worth", "/features/accounts"],
      ["preview-moment-checkin", "About accounts and the monthly check-in", "/features/accounts"],
      ["preview-moment-breathing-room", "About budget and breathing room", "/features/budget"],
    ] as const) {
      const link = within(screen.getByTestId(testId)).getByRole("link", { name });
      expect(link.getAttribute("href")).toBe(href);
    }
    expect(screen.queryByRole("link", { name: /read more/i })).toBeNull();
  });
});

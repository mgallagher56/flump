import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { MobileAppPage } from "./MobileAppPage";

vi.mock("../../utils/url", () => ({ getAppUrl: () => "https://app.example.test" }));

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <MobileAppPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("MobileAppPage (feature review, 9 Dec 2026)", () => {
  it("is headed 'Flump on your phone', with the fog line and the brand line beside it", async () => {
    renderPage();
    const hero = screen.getByTestId("mobile-app-hero");
    expect(
      within(hero).getByRole("heading", { level: 1, name: "Flump on your phone" }),
    ).toBeDefined();
    // Owner, 20 Dec 2026: "Less fog, wherever you go", with "Flump: finance without the fog" near it.
    expect(within(hero).getByText("Less fog, wherever you go.")).toBeDefined();
    expect(within(hero).getByText("Flump: finance without the fog")).toBeDefined();
    await waitFor(() =>
      expect(document.title).toBe("Flump mobile app for Android and iOS | Flump"),
    );
  });

  it("leads with Get started like the area pages, the store badges under it, and no store link", () => {
    renderPage();
    const hero = screen.getByTestId("mobile-app-hero");
    const badges = screen.getByTestId("mobile-app-hero-badges");
    const cta = within(hero).getByRole("link", { name: "Get started" });
    // The call to action comes before the badges, as on the home hero.
    expect(cta.compareDocumentPosition(badges) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const stores = within(badges).getByRole("list", { name: "App stores" });
    expect(
      within(stores)
        .getAllByRole("img")
        .map((img) => img.getAttribute("alt")),
    ).toEqual(["App Store, coming soon", "Google Play, coming soon"]);
    const main = screen.getByRole("main");
    const hrefs = within(main)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "");
    expect(hrefs).toEqual(["https://app.example.test/signup"]);
    expect(hrefs.join(" ")).not.toMatch(/apple\.com|play\.google/);
  });

  it("lists what the app does today, five facts, beside the app's Home screen in a phone", () => {
    const { container } = renderPage();
    const facts = screen.getByRole("list", { name: "What the app does" });
    expect(
      within(facts)
        .getAllByRole("listitem")
        .map((li) => li.getAttribute("data-fact")),
    ).toEqual(["same-figures", "hide-amounts", "app-lock", "offline", "calculators"]);
    // Owner, 20 Dec 2026: kept up to date on both, offline changes sent later, calculators without signing up.
    expect(facts.textContent).toContain("stay up to date on your phone and the website");
    expect(facts.textContent).toContain("sent once you are back online");
    expect(facts.textContent).not.toMatch(/five areas/);
    expect(facts.textContent).toContain("Hide amounts");
    expect(facts.textContent).toContain("App lock");
    expect(container.querySelector("[data-app-phone] [data-phone-frame] img")).not.toBeNull();
  });

  it("claims no store release and no download, and keeps the page rules", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main.textContent).not.toMatch(/download now|get it on|available (now|on)|out now/i);
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["What the app does", "Until the app is out"]);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("adds the two ways of working once the work log is open to everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["workLog"]);
    renderPage();
    vi.unstubAllGlobals();
    const main = screen.getByRole("main");
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["What the app does", "However you are paid", "Until the app is out"]);
    expect(screen.getByRole("list", { name: "If you are employed" })).toBeDefined();
    expect(screen.getByRole("list", { name: "If you work for yourself" })).toBeDefined();
    expectPageRules(main, { projectionNotices: 0 });
  });
});

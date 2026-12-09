import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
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
  it("is headed 'Flump on your phone' and says the app is for Android and iOS", async () => {
    renderPage();
    const hero = screen.getByTestId("mobile-app-hero");
    expect(
      within(hero).getByRole("heading", { level: 1, name: "Flump on your phone" }),
    ).toBeDefined();
    expect(hero.textContent).toContain("Android and iOS");
    await waitFor(() =>
      expect(document.title).toBe("Flump mobile app for Android and iOS | Flump"),
    );
  });

  it("shows greyed store badges and Join the waitlist in the hero, and no store link", () => {
    renderPage();
    const badges = screen.getByTestId("mobile-app-hero-badges");
    const stores = within(badges).getByRole("list", { name: "App stores" });
    expect(
      within(stores)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Coming soon toApp Store", "Coming soon toGoogle Play"]);
    const main = screen.getByRole("main");
    const hrefs = within(main)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "");
    expect(hrefs).toEqual(["https://app.example.test/login", "/preview"]);
    expect(hrefs.join(" ")).not.toMatch(/apple\.com|play\.google/);
  });

  it("lists what the app does today, six facts, beside the Home sample in a phone outline", () => {
    const { container } = renderPage();
    const facts = screen.getByRole("list", { name: "What the app does" });
    expect(
      within(facts)
        .getAllByRole("listitem")
        .map((li) => li.getAttribute("data-fact")),
    ).toEqual(["same-figures", "five-areas", "hide-amounts", "app-lock", "offline", "calculators"]);
    expect(facts.textContent).toContain("Hide amounts");
    expect(facts.textContent).toContain("App lock");
    expect(container.querySelector('[data-phone-frame] [data-sample="picture"]')).not.toBeNull();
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
});

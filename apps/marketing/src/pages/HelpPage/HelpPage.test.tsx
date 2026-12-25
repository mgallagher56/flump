import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { HelpPage } from "./HelpPage";

afterEach(() => {
  vi.unstubAllGlobals();
});

const renderPage = (areas: ReadonlyArray<string>) => {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", areas);
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <HelpPage />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

const topicNames = () =>
  within(screen.getByRole("list", { name: "Topics" }))
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);

describe("HelpPage", () => {
  it("lists every topic with its articles, and the ways on", () => {
    renderPage(["helpCentre", "accountsList", "checkIn", "budget", "pay", "selfAssessment"]);
    expect(topicNames()).toEqual([
      "Get started",
      "Accounts and check-in",
      "Budget",
      "Income and Self Assessment",
      "Your account and privacy",
    ]);
    const budget = within(screen.getByRole("list", { name: "Budget" }));
    expect(budget.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/help/add-a-bill",
      "/help/change-your-breathing-room",
    ]);
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: "Contact us" }).getAttribute("href")).toBe(
      "/contact",
    );
    expect(within(main).getByRole("link", { name: "Money guides" }).getAttribute("href")).toMatch(
      /\/learn$/,
    );
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("leaves out the articles, topics and shortcuts of areas that are not open", () => {
    renderPage(["helpCentre", "accountsList"]);
    expect(topicNames()).toEqual([
      "Get started",
      "Accounts and check-in",
      "Your account and privacy",
    ]);
    const often = within(screen.getByRole("list", { name: "Suggested articles" }));
    expect(often.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/help/download-your-data",
      "/help/close-an-account",
    ]);
  });
});

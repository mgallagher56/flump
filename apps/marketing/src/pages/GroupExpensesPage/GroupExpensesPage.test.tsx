import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { splitBillHref } from "../../utils/site";
import { GroupExpensesPage } from "./GroupExpensesPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <GroupExpensesPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const band = (id: string) => document.querySelector(`#${id}`)?.textContent ?? "";

describe("GroupExpensesPage", () => {
  it("has its picture beside the title", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main.querySelector('[data-hero-picture="GroupExpensesPage"]')).not.toBeNull();
  });

  it("goes from who owes what to the ways to split, being away, one bill, then the close", async () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(
      "Share costs with other people",
    );
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "See who owes what",
      "Split it your way",
      "Made for being away together",
      "Just one bill?",
      "Ready to see your own figures?",
    ]);
    // The hero and the close each carry the one "Get started", as on the area pages.
    expectPageRules(screen.getByTestId("group-expenses-hero"), { projectionNotices: 0 });
    expectPageRules(screen.getByTestId("feature-final-cta"), { projectionNotices: 0 });
    await waitFor(() => expect(document.title).toBe("Group expenses | Flump"));
  });

  it("writes the trip's figures in pounds and pence, beside one way to settle them", () => {
    renderPage();
    expect(band("how")).toContain("Lisbon: £480.00£160.00 each");
    expect(band("how")).toContain("Ben owes £70.00");
    expect(band("how")).toContain("Chloe pays Asha £130.00. Ben pays Asha £70.00.");
  });

  it("names each way to split with what was split", () => {
    renderPage();
    const cards = [...document.querySelectorAll("#split h3")].map((title) => [
      title.textContent,
      title.nextElementSibling?.textContent,
    ]);
    expect(cards).toEqual([
      ["Equally", "Dinner: £90.00"],
      ["By percentage", "Apartment: £360.00 split 50%, 25% and 25%"],
      ["By exact amounts", "Groceries: £48.00"],
    ]);
  });

  it("tags every card that shows a figure, and not the one that shows none", () => {
    renderPage();
    const tagged = [...document.querySelectorAll("#more h3")].map((title) => [
      title.textContent,
      title.parentElement?.nextElementSibling?.textContent,
    ]);
    expect(tagged).toEqual([
      ["Share a link", undefined],
      ["Spend in another currency", "Example"],
      ["Add costs with no signal", "Example"],
    ]);
    expect(band("more")).toContain("€50.00");
    expect(band("more")).toContain("£43.50");
  });

  it("sends someone with one bill to the web app's calculator", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Open Split a bill" }).getAttribute("href")).toBe(
      splitBillHref(),
    );
    expect(
      screen.getByRole("img", {
        name: "What each person pays: Person 1 £26.40, Person 2 £26.40, Person 3 £26.40, Person 4 £26.40",
      }),
    ).toBeDefined();
  });
});

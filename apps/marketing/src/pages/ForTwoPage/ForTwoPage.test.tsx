import { addedByLine } from "@flump/copy/household";
import { HOUSEHOLD_BUDGET } from "@flump/copy/householdBudget";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { ForTwoPage } from "./ForTwoPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <ForTwoPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const band = (id: string) => document.querySelector(`#${id}`)?.textContent ?? "";

/** A list's items under the card with this title. */
const itemsOf = (title: string) => {
  const card = screen.getByRole("heading", { level: 3, name: title }).parentElement?.parentElement;
  return [...(card?.querySelectorAll("li") ?? [])].map((item) => item.textContent);
};

describe("ForTwoPage", () => {
  it("has its picture beside the title", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main.querySelector('[data-hero-picture="ForTwoPage"]')).not.toBeNull();
  });

  it("goes from the shared costs to what is shared, then the close", async () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe("A budget for two");
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "What you share each month",
      "You choose what to share",
      "Ready to see your own figures?",
    ]);
    expectPageRules(screen.getByTestId("for-two-hero"), { projectionNotices: 0 });
    expectPageRules(screen.getByTestId("feature-final-cta"), { projectionNotices: 0 });
    await waitFor(() => expect(document.title).toBe("A budget for two | Flump"));
  });

  it("lists each shared cost with who added it, and one total for the two of them", () => {
    renderPage();
    const pairs = screen
      .getAllByRole("term")
      .map((term) => `${term.textContent} ${term.nextElementSibling?.textContent}`);
    expect(pairs.slice(0, 6)).toEqual([
      "Rent JointAdded by Alex £475",
      "Rent JointAdded by Sam £475",
      "Energy JointAdded by Alex £60",
      "Energy JointAdded by Sam £60",
      "BroadbandAdded by Alex £30",
      "GroceriesAdded by Sam £300",
    ]);
    expect(
      screen.getByRole("img", {
        name: "Shared costs a month: Housing £950, Bills £150, Food £300",
      }),
    ).toBeDefined();
    // One person's costs add up to 565 or 835: the app never shows a total for one person.
    expect(band("shared")).not.toMatch(/£565|£835/);
  });

  it("uses the app's own words for the shared figures", () => {
    renderPage();
    const words = band("shared");
    for (const label of [
      HOUSEHOLD_BUDGET.totalLabel,
      HOUSEHOLD_BUDGET.breathingTitle,
      `${HOUSEHOLD_BUDGET.moneyToDrawOn}£4,200`,
      `${HOUSEHOLD_BUDGET.monthlyEssentials}£1,400`,
      addedByLine("other", "Sam"),
      "3 months",
    ]) {
      expect(words).toContain(label);
    }
    expect(HOUSEHOLD_BUDGET.totalJointNote).toContain(
      "Each joint cost counts at the share of the person who added it.",
    );
    expect(words).toContain("Each joint cost counts at the share of the person who added it.");
  });

  it("says what the other person sees and what stays private", () => {
    renderPage();
    expect(itemsOf("What the other person sees")).toEqual([
      "A shared cost's name and category",
      "Your share of its monthly amount",
      "Whether it is joint",
      "A shared account's name, type and monthly balances",
      "Your first name",
      "A retirement estimate if you share one",
      "Who earns more if you both switch that on",
    ]);
    expect(itemsOf("What stays with you")).toEqual([
      "The amount you earn",
      "Costs and accounts you have not shared",
      "Your notes",
      "What you have left over",
    ]);
  });
});

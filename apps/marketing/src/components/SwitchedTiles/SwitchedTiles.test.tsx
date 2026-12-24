import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { BUDGET_FOR_TWO, GROUP_EXPENSES, SELF_EMPLOYED } from "../../utils/switchedPages";
import type { SwitchedPage } from "../../utils/switchedPages";
import { SwitchedTiles } from "./SwitchedTiles";
import { tile, tiles } from "./SwitchedTiles.styles";

const rowOf = (count: number): Array<SwitchedPage> =>
  Array.from({ length: count }, (_, index) => ({
    ...GROUP_EXPENSES,
    path: `/features/example-${index}`,
  }));

const renderTiles = (pages?: Array<SwitchedPage>) =>
  render(
    <MemoryRouter>
      <SwitchedTiles pages={pages} />
    </MemoryRouter>,
  );

describe("SwitchedTiles", () => {
  it("is nothing at all while no page is open", () => {
    expect(renderTiles([]).container.innerHTML).toBe("");
    // The default is the open pages, and an unread list opens none.
    expect(renderTiles().container.innerHTML).toBe("");
  });

  it("shows the feature's name, words and tagged picture, linked to its page", () => {
    renderTiles([GROUP_EXPENSES]);
    const row = within(screen.getByRole("list", { name: "More Flump features" }));
    expect(row.getByRole("link", { name: "Group expenses" }).getAttribute("href")).toBe(
      "/features/group-expenses",
    );
    expect(
      row.getByText(
        "Share the costs of a trip or a home and see who owes what. It is always free to use.",
      ),
    ).toBeDefined();
    expect(row.getByText("Example")).toBeDefined();
    expect(row.getByRole("list", { name: "Who owes what" }).textContent).toContain(
      "Asha is owed £200.00",
    );
  });

  it("draws a week of hours for working for yourself", () => {
    renderTiles([SELF_EMPLOYED]);
    expect(screen.getByRole("link", { name: "Working for yourself" }).getAttribute("href")).toBe(
      "/features/self-employed",
    );
    expect(
      screen.getByText("Log your hours, make your invoices and see an estimate of your tax bill."),
    ).toBeDefined();
    expect(
      screen.getByRole("img", { name: "Hours in a week: Mon 6h, Tue 4h, Wed 0h, Thu 7h, Fri 3h" }),
    ).toBeDefined();
  });

  it("draws the budget for two as its shared costs, each named in the picture's own words", () => {
    renderTiles([BUDGET_FOR_TWO]);
    expect(screen.getByRole("link", { name: "A budget for two" }).getAttribute("href")).toBe(
      "/features/for-two",
    );
    expect(screen.getByText("See the costs you choose to share in one budget.")).toBeDefined();
    expect(screen.getByText("£1,400")).toBeDefined();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Shared costs a month: Housing £950, Bills £150, Food £300",
    );
    expect(screen.getByText("Example")).toBeDefined();
  });

  it.each([
    [1, 1, true],
    [2, 2, false],
    [3, 3, false],
    [4, 3, false],
  ] as const)(
    "lays out %i open pages in %i columns, wide only when alone",
    (open, columns, wide) => {
      renderTiles(rowOf(open));
      const list = screen.getByRole("list", { name: "More Flump features" });
      expect(list.children).toHaveLength(open);
      expect(list.className).toBe(tiles({ count: columns }));
      expect(list.querySelector("li > *")?.className.includes(tile({ wide }))).toBe(true);
    },
  );
});

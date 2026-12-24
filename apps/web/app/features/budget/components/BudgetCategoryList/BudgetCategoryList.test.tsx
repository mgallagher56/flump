import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import type { BudgetEntry } from "~/types/budget";
import { BudgetCategoryList, INCOME_CATEGORY, rankCategories } from "./BudgetCategoryList";

// The global setup renders links as their children; render a real anchor so link rows are found.
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const entry = (overrides: Partial<BudgetEntry>): BudgetEntry => ({
  id: "e1",
  userId: "u1",
  category: "housing",
  name: "Rent",
  amount: 1000,
  frequency: "monthly",
  isEssential: true,
  isIncome: false,
  isPrimaryIncome: false,
  isDefault: false,
  notes: null,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

const entries = [
  entry({ id: "i", category: "income", name: "Salary", amount: 3000, isIncome: true }),
  entry({}),
  entry({ id: "g", category: "expenses", name: "Groceries", amount: 400 }),
  entry({ id: "b", category: "bills", name: "Water", amount: 480, frequency: "annual" }),
];

const categories = ["housing", "bills", "expenses", "savings", "income", "pets"];

const middle = () => screen.getByTestId("budget-ring-middle").textContent;
const press = (testId: string) => fireEvent.click(screen.getByTestId(testId));

describe("rankCategories", () => {
  it("keeps one order, leaving out income and categories with no amount", () => {
    // Owner item 33a: savings and pets hold nothing, so they are not shown as empty lines.
    expect(rankCategories(categories, entries).map((r) => r.category)).toEqual([
      "housing",
      "bills",
      "expenses",
    ]);
  });

  it("leaves out a category whose only entries are £0, such as an old ISA suggestion", () => {
    const rows = rankCategories(
      ["housing", "savings"],
      [entry({}), entry({ id: "isa", category: "savings", name: "ISA / Investments", amount: 0 })],
    );
    expect(rows.map((r) => r.category)).toEqual(["housing"]);
  });

  it("keeps empty categories at the foot for the editor", () => {
    expect(rankCategories(categories, entries, { keepEmpty: true }).map((r) => r.category)).toEqual(
      ["housing", "bills", "expenses", "savings", "pets"],
    );
  });

  it("adds a category that only exists on an entry", () => {
    const rows = rankCategories(["housing"], [entry({ category: "travel", amount: 50 })]);
    expect(rows.map((r) => r.category)).toEqual(["travel"]);
  });

  it("leaves out a custom category whose entries are all income", () => {
    const rows = rankCategories(
      ["housing", "side-work"],
      [entry({}), entry({ id: "s", category: "side-work", amount: 200, isIncome: true })],
    );
    expect(rows.map((r) => r.category)).toEqual(["housing"]);
    expect(rankCategories([INCOME_CATEGORY], [])).toEqual([]);
  });

  it("treats an entry in the income category as income even when its flag is off", () => {
    const rows = rankCategories(
      ["housing", INCOME_CATEGORY],
      [entry({}), entry({ id: "u", category: INCOME_CATEGORY, amount: 900, isIncome: false })],
    );
    expect(rows.map((r) => r.category)).toEqual(["housing"]);
    expect(rows[0]?.total).toBe(1000);
  });

  it("keeps a mixed category but counts only its spending", () => {
    const rows = rankCategories(
      ["pets"],
      [
        entry({ id: "p1", category: "pets", amount: 60 }),
        entry({ id: "p2", category: "pets", amount: 100, isIncome: true }),
      ],
    );
    expect(rows).toEqual([
      { category: "pets", label: expect.any(String), total: 60, count: 1, notSet: false },
    ]);
  });

  it("keeps a category whose linked line is not set, and never counts that line as £0", () => {
    // Housing: a linked rent with no saved rent (Not set) beside a £80 service charge.
    const rows = rankCategories(
      ["housing", "bills"],
      [
        entry({ id: "linked:housing", amount: 0, linked: "housing", notSet: true }),
        entry({ id: "s", name: "Service charge", amount: 80 }),
        entry({ id: "w", category: "bills", name: "Water", amount: 40 }),
      ],
    );
    expect(rows.find((r) => r.category === "housing")).toMatchObject({ notSet: true, count: 2 });
    // Only a Not set line in it: kept, so the Not set line is seen.
    const only = rankCategories(
      ["housing"],
      [entry({ id: "linked:housing", amount: 0, linked: "housing", notSet: true })],
    );
    expect(only.map((r) => r.category)).toEqual(["housing"]);
  });
});

describe("<BudgetCategoryList /> Not set", () => {
  it("shows Not set for a category total that a linked line leaves unknown, muted in the amount column", () => {
    customRender(
      <BudgetCategoryList
        categories={["housing"]}
        entries={[entry({ id: "linked:housing", amount: 0, linked: "housing", notSet: true })]}
        goingOut={null}
        openCategory={null}
        renderEntries={() => null}
        onToggleCategory={() => {}}
      />,
    );
    const row = screen.getByTestId("budget-category-housing");
    expect(row.textContent).toContain("Not set");
    expect(row.textContent).not.toContain("£0");
    const notSet = within(row).getByText("Not set").closest<HTMLElement>("[data-unknown='true']");
    expect(notSet.className).toContain("min-w_6ch");
    expect(notSet.className).toContain("ta_right");
    expect(notSet.className).not.toContain("fw_bold");
    // The amount column carries its own hook, so stories and tests never find it by a class.
    expect(within(row).getByTestId("budget-amount-housing")).toBe(notSet);
  });
});

describe("<BudgetCategoryList />", () => {
  const props = {
    categories,
    entries,
    // Going out as the card shows it: 1,000 + 400 + 480 / 12 (= 40) = 1,440.
    goingOut: 1440,
    openCategory: null,
    onToggleCategory: vi.fn(),
    renderEntries: (cat: string) => <p>Entries for {cat}</p>,
    onAddCategory: vi.fn(),
  };

  it("is titled Where your money goes", () => {
    customRender(<BudgetCategoryList {...props} />);
    expect(screen.getByRole("heading", { name: "Where your money goes" })).toBeDefined();
  });

  it("shows one figure per row, leaves income out and marks rows as list rows", () => {
    const { container } = customRender(<BudgetCategoryList {...props} />);
    const rows = container.querySelectorAll("[data-list-row]");
    expect(rows).toHaveLength(3);
    expect(screen.queryByTestId("budget-category-income")).toBeNull();
    // A category with no amount is not listed (owner item 33a).
    expect(screen.queryByTestId("budget-category-savings")).toBeNull();
    expect(screen.queryByText("£3,000")).toBeNull();
    expect(within(rows[0] as HTMLElement).getByText("£1,000")).toBeDefined();
    expect(within(rows[1] as HTMLElement).getByText("£40")).toBeDefined();
    // No entry-count line and no share bars: the amount is the row's one figure.
    expect(screen.queryByText(/\d+ entr(y|ies)|No entries yet/)).toBeNull();
    expect(container.querySelector('[role="progressbar"]')).toBeNull();
  });

  it("shows metaFor's line under a row's name when it returns text", () => {
    customRender(
      <BudgetCategoryList
        {...props}
        metaFor={(cat) => (cat === "housing" ? "Renting" : undefined)}
      />,
    );
    const housing = screen.getByTestId("budget-category-housing");
    expect(within(housing).getByText("Renting")).toBeDefined();
    // Rows metaFor leaves alone show their name, share and amount only. Going out is 1,000 +
    // 400 + 480 / 12 (= 40) = 1,440; 400 / 1,440 = 27.8%, so 28%.
    expect(screen.getByTestId("budget-category-expenses").textContent).toBe(
      "Expenses28% of going out, £400",
    );
  });

  it("shows each row's share of going out beside its amount, in whole percent (owner, 20 Dec 2026)", () => {
    customRender(<BudgetCategoryList {...props} />);
    // Going out is 1,440 (see above). Housing 1,000 / 1,440 = 69.4%, so 69%; bills 40 / 1,440 =
    // 2.8%, so 3%. Income is not going out, so it has no share.
    expect(screen.getByTestId("budget-share-housing").textContent).toBe("69% of going out, ");
    expect(screen.getByTestId("budget-share-expenses").textContent).toBe("28% of going out, ");
    expect(screen.getByTestId("budget-share-bills").textContent).toBe("3% of going out, ");
    expect(screen.getByTestId("budget-share-housing").className).toMatch(/tabular-nums/);
  });

  it('shows "<1%" for a category under half a percent of going out', () => {
    customRender(
      <BudgetCategoryList
        {...props}
        entries={[entry({ amount: 1000 }), entry({ id: "p", category: "pets", amount: 4 })]}
        goingOut={1004}
      />,
    );
    // 4 / 1,004 = 0.4%, which rounds to 0.
    expect(screen.getByTestId("budget-share-pets").textContent).toBe("<1% of going out, ");
  });

  it("shows no shares while a linked line is not set, as going out is then unknown", () => {
    customRender(
      <BudgetCategoryList
        {...props}
        entries={[
          entry({ amount: 0, notSet: true }),
          entry({ id: "g", category: "expenses", amount: 400 }),
        ]}
        goingOut={null}
      />,
    );
    expect(screen.queryByTestId("budget-share-expenses")).toBeNull();
    expect(screen.queryByTestId("budget-share-housing")).toBeNull();
  });

  it("puts savings last, said not to be part of going out, with no share and no slice", () => {
    const withSavings = [
      entry({ id: "isa", category: "savings", name: "ISA", amount: 200, isEssential: false }),
      ...entries,
    ];
    const { container } = customRender(<BudgetCategoryList {...props} entries={withSavings} />);
    expect(screen.getByTestId("budget-category-savings").textContent).toBe(
      "SavingsNot part of going out£200",
    );
    expect(screen.queryByTestId("budget-ring-slice-savings")).toBeNull();
    const rows = [...container.querySelectorAll("[data-list-row]")];
    expect(
      rows.map((row) => row.querySelector("[data-testid]")?.getAttribute("data-testid")),
    ).toEqual([
      "budget-category-housing",
      "budget-category-bills",
      "budget-category-expenses",
      "budget-category-savings",
    ]);
  });

  it("works spending shares against spending only, never the savings (owner, 21 Dec 2026)", () => {
    const withSavings = [
      ...entries,
      entry({ id: "isa", category: "savings", name: "ISA", amount: 560, isEssential: false }),
    ];
    // Going out stays 1,440 with savings of 560 in the budget. Housing 1,000 / 1,440 = 69.4%, so
    // 69%. Had savings counted, 1,000 / 2,000 = 50%.
    customRender(<BudgetCategoryList {...props} entries={withSavings} />);
    expect(screen.getByTestId("budget-share-housing").textContent).toBe("69% of going out, ");
    expect(screen.getByTestId("budget-share-expenses").textContent).toBe("28% of going out, ");
  });

  describe("the ring", () => {
    // Going out: 1,000 + 40 + 400 + 90 + 30 = 1,560. Other: 90 + 30 = 120.
    const withOwn = [
      ...entries,
      entry({ id: "p", category: "pets", name: "Vet", amount: 30 }),
      entry({ id: "c", category: "car", name: "Fuel", amount: 90 }),
    ];
    const ringProps = {
      ...props,
      categories: [...categories, "car"],
      entries: withOwn,
      goingOut: 1560,
    };

    it("gives each row's icon its slice's colour, in the same order", () => {
      const { container } = customRender(<BudgetCategoryList {...ringProps} />);
      const tones = (selector: string) =>
        [...container.querySelectorAll(selector)].map((el) => el.getAttribute("data-tile-tone"));
      expect(tones("#budget-ring [data-tile-tone]")).toEqual(["teal", "violet", "rose", "slate"]);
      expect(tones("button [data-tile-tone]")).toEqual(["teal", "violet", "rose", "slate"]);
    });

    it("chooses a slice when it is pressed and lets it go when pressed again", () => {
      const onToggleCategory = vi.fn();
      customRender(<BudgetCategoryList {...ringProps} onToggleCategory={onToggleCategory} />);
      expect(middle()).toBe("Going out£1,560a month");
      press("budget-ring-hit-housing");
      // 1,000 / 1,560 = 64.1%.
      expect(middle()).toBe("Housing£1,00064% of going out");
      press("budget-ring-hit-housing");
      expect(middle()).toBe("Going out£1,560a month");
      expect(onToggleCategory).not.toHaveBeenCalled();
    });

    it("lets a pressed slice go when a category is opened from outside the list", () => {
      const { rerender } = customRender(<BudgetCategoryList {...ringProps} />);
      press("budget-ring-hit-housing");
      rerender(<BudgetCategoryList {...ringProps} openCategory="expenses" />);
      expect(middle()).toBe("Expenses£40026% of going out");
    });

    it("shows the open category in the middle", () => {
      customRender(<BudgetCategoryList {...ringProps} openCategory="expenses" />);
      // 400 / 1,560 = 25.6%.
      expect(middle()).toBe("Expenses£40026% of going out");
    });

    it("groups the person's own categories in Other, largest first, which opens to list them", () => {
      customRender(<BudgetCategoryList {...ringProps} />);
      // 120 / 1,560 = 7.7%.
      const other = screen.getByTestId("budget-group-other");
      expect(other.textContent).toBe("OtherCar and Pets8% of going out, £120");
      expect(other.getAttribute("aria-expanded")).toBe("false");
      expect(screen.queryByTestId("budget-category-car")).toBeNull();
      fireEvent.click(other);
      expect(other.getAttribute("aria-expanded")).toBe("true");
      expect(screen.getByTestId("budget-category-car").textContent).toContain("£90");
      expect(screen.getByTestId("budget-category-pets").textContent).toContain("£30");
      expect(middle()).toBe("Other£1208% of going out");
      fireEvent.click(other);
      expect(screen.queryByTestId("budget-category-car")).toBeNull();
    });

    it("opens Other with one of its categories, and closes that category with it", () => {
      const onToggleCategory = vi.fn();
      customRender(
        <BudgetCategoryList
          {...ringProps}
          openCategory="pets"
          onToggleCategory={onToggleCategory}
        />,
      );
      expect(screen.getByText("Entries for pets")).toBeDefined();
      press("budget-group-other");
      expect(onToggleCategory).toHaveBeenCalledExactlyOnceWith("pets");
    });

    it("closes another open category when Other opens", () => {
      const onToggleCategory = vi.fn();
      customRender(
        <BudgetCategoryList
          {...ringProps}
          openCategory="bills"
          onToggleCategory={onToggleCategory}
        />,
      );
      press("budget-group-other");
      expect(onToggleCategory).toHaveBeenCalledExactlyOnceWith("bills");
    });

    it("names the slice after a lone category of the person's own, with no Other row", () => {
      customRender(
        <BudgetCategoryList
          {...props}
          entries={[entry({}), entry({ id: "p", category: "pets", amount: 250 })]}
          goingOut={1250}
        />,
      );
      expect(screen.queryByTestId("budget-group-other")).toBeNull();
      press("budget-ring-hit-other");
      // 250 / 1,250 = 20%.
      expect(middle()).toBe("Pets£25020% of going out");
    });

    it("shows a notice for a category inside Other while Other is closed", () => {
      customRender(
        <BudgetCategoryList
          {...ringProps}
          noticeFor={(cat) => (cat === "pets" ? <div role="note">Pets note</div> : null)}
        />,
      );
      expect(screen.getByRole("note").textContent).toBe("Pets note");
      press("budget-group-other");
      expect(screen.getAllByRole("note")).toHaveLength(1);
    });

    it("draws no ring while going out is unknown, or with one category", () => {
      const { rerender } = customRender(<BudgetCategoryList {...ringProps} goingOut={null} />);
      expect(screen.queryByTestId("budget-ring")).toBeNull();
      expect(screen.getByTestId("budget-category-housing")).toBeDefined();
      rerender(<BudgetCategoryList {...props} entries={[entry({})]} goingOut={1000} />);
      expect(screen.queryByTestId("budget-ring")).toBeNull();
    });
  });

  it("makes a row a link with hrefFor, named in full, with no entries panel", () => {
    customRender(
      <BudgetCategoryList
        {...props}
        hrefFor={(cat) =>
          cat === "housing" ? { to: "/app/mortgage", page: "mortgage page" } : undefined
        }
        metaFor={(cat) => (cat === "housing" ? "Mortgage" : undefined)}
        openCategory="housing"
      />,
    );
    const housing = screen.getByRole("link", {
      name: /^Housing\s*Mortgage\s*69% of going out,\s*£1,000 a month, open the mortgage page$/,
    });
    expect(housing.getAttribute("href")).toBe("/app/mortgage");
    expect(housing.getAttribute("aria-expanded")).toBeNull();
    expect(screen.queryByText("Entries for housing")).toBeNull();
    // Other rows still open their entries.
    expect(screen.getByTestId("budget-category-expenses").getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("opens a row's entries and reports the toggle", () => {
    const onToggleCategory = vi.fn();
    const { rerender } = customRender(
      <BudgetCategoryList {...props} onToggleCategory={onToggleCategory} />,
    );
    const housing = screen.getByTestId("budget-category-housing");
    expect(housing.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(housing);
    expect(onToggleCategory).toHaveBeenCalledWith("housing");

    rerender(<BudgetCategoryList {...props} openCategory="housing" />);
    expect(screen.getByTestId("budget-category-housing").getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByText("Entries for housing")).toBeDefined();
  });

  it("marks the open category's row so it reads as the heading of its entries", () => {
    customRender(<BudgetCategoryList {...props} openCategory="housing" />);
    const open = screen.getByTestId("budget-category-housing").className;
    const closed = screen.getByTestId("budget-category-expenses").className;
    expect(open).not.toBe(closed);
  });

  it("puts Edit budget on the section's heading row when given", () => {
    const onEditBudget = vi.fn();
    customRender(<BudgetCategoryList {...props} onEditBudget={onEditBudget} />);
    const header = screen.getByTestId("budget-categories-header");
    fireEvent.click(within(header).getByRole("button", { name: "Edit budget" }));
    expect(onEditBudget).toHaveBeenCalled();
  });

  it("has one Add category button at the foot", () => {
    const onAddCategory = vi.fn();
    customRender(<BudgetCategoryList {...props} onAddCategory={onAddCategory} />);
    const buttons = screen.getAllByRole("button", { name: "Add category" });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0] as HTMLElement);
    expect(onAddCategory).toHaveBeenCalled();
  });

  it("shows a row's notice under it, outside its closed entries", () => {
    customRender(
      <BudgetCategoryList
        {...props}
        noticeFor={(cat) => (cat === "bills" ? <div role="note">Bills note</div> : null)}
      />,
    );
    const note = screen.getByRole("note");
    expect(note.textContent).toBe("Bills note");
    expect(note.closest("[hidden]")).toBeNull();
    expect(
      note.closest("[data-list-row]")?.contains(screen.getByTestId("budget-category-bills")),
    ).toBe(true);
  });

  it("renders a budget IconTile stamp, 64px row height, and bold tabular right-aligned figures", () => {
    const { container } = customRender(<BudgetCategoryList {...props} />);
    const tiles = container.querySelectorAll(
      '[data-list-row] [data-domain="budget"][data-size="32"]',
    );
    expect(tiles).toHaveLength(3);
    for (const tile of tiles) {
      expect(tile.getAttribute("aria-hidden")).toBe("true");
    }
    const row = screen.getByTestId("budget-category-housing");
    expect(row.className).toContain("min-h_16");
    expect(row.className).toContain("py_2.5");
    const figure = within(row).getByText("£1,000").closest<HTMLElement>("[class]");
    expect(figure.className).toContain("fw_bold");
    expect(figure.className).toContain("fv-num_tabular-nums");
    expect(figure.className).toContain("min-w_6ch");
    expect(figure.className).toContain("ta_right");
  });
});

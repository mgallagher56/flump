// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  budgetPickGroups,
  budgetPickGroupTicks,
  budgetPickNames,
  budgetPicksToAdd,
  NO_BUDGET_PICKS,
  pickedBudgetItems,
  withBudgetPickGroup,
  withBudgetPicks,
  withOwnBudgetPick,
} from "./budget-pick-list.js";
import type { BudgetPickGroup, BudgetPickGroupKey } from "./budget-pick-list.js";

const groupOf = (groups: ReadonlyArray<BudgetPickGroup>, key: BudgetPickGroupKey) => {
  const group = groups.find((g) => g.key === key);
  if (!group) {
    throw new Error(`no ${key} group`);
  }
  return group;
};

const shown = (ukRules: boolean) =>
  budgetPickGroups([], ukRules).map((g) => [g.key, g.items.map((item) => item.label)] as const);

const inBudget = (entries: Parameters<typeof budgetPickGroups>[0]) =>
  budgetPickGroups(entries, true).flatMap((g) =>
    g.items.filter((item) => item.inBudget).map((item) => item.label),
  );

describe("the list of costs", () => {
  it("offers every section in order under UK rules", () => {
    expect(shown(true)).toEqual([
      ["home", ["Rent or mortgage", "Home insurance"]],
      [
        "bills",
        [
          "Council tax",
          "Gas and electricity",
          "Water",
          "Broadband",
          "Mobile phone",
          "TV licence",
          "Streaming and subscriptions",
        ],
      ],
      ["everyday", ["Groceries", "Eating out and takeaways", "Clothes and shoes", "Haircuts"]],
      [
        "travel",
        ["Fuel", "Car insurance", "Car tax", "MOT and car repairs", "Bus and train fares"],
      ],
      [
        "occasional",
        ["Birthdays and Christmas", "Holidays", "Dentist and glasses", "Gym or sports"],
      ],
      [
        "children",
        [
          "Childcare or nursery",
          "After-school club",
          "School meals",
          "School uniform",
          "Children's activities",
          "Pocket money",
          "Child maintenance",
        ],
      ],
      ["pets", ["Pet food", "Pet insurance", "Vet bills"]],
    ]);
  });

  it("leaves out what only the UK has elsewhere, and says car servicing without the MOT", () => {
    const elsewhere = new Map(shown(false));
    expect(elsewhere.get("bills")).toEqual([
      "Gas and electricity",
      "Water",
      "Broadband",
      "Mobile phone",
      "Streaming and subscriptions",
    ]);
    expect(elsewhere.get("travel")).toEqual([
      "Fuel",
      "Car insurance",
      "Car servicing and repairs",
      "Bus and train fares",
    ]);
  });

  it("starts every cost at 0, and only the costs paid once or twice a year as yearly", () => {
    const items = budgetPickGroups([], true).flatMap((g) => g.items);
    expect(items.filter(({ entry }) => entry.amount !== 0 || entry.isIncome)).toEqual([]);
    expect(
      items.filter(({ entry }) => entry.frequency === "annual").map((item) => item.label),
    ).toEqual([
      "Home insurance",
      "TV licence",
      "Car insurance",
      "Car tax",
      "MOT and car repairs",
      "Birthdays and Christmas",
      "Holidays",
      "Dentist and glasses",
      "School uniform",
      "Vet bills",
    ]);
  });

  it("saves nothing but rent or mortgage under housing, which holds payment rows only", () => {
    const housing = budgetPickGroups([], true)
      .flatMap((g) => g.items)
      .filter(({ entry }) => entry.category === "housing");
    expect(housing.map(({ entry }) => entry.name)).toEqual(["Rent / Mortgage"]);
  });
});

describe("what the budget already has", () => {
  it("knows a cost by another name and in any spending category", () => {
    expect(
      inBudget([
        { name: "Mortgage payment", category: "housing" },
        { name: "Petrol", category: "Car" },
        { name: "MOT", category: "Car" },
        { name: "Phone & broadband", category: "bills" },
        { name: "Nursery fees", category: "expenses" },
      ]),
    ).toEqual([
      "Rent or mortgage",
      "Broadband",
      "Fuel",
      "MOT and car repairs",
      "Childcare or nursery",
    ]);
  });

  it("does not count money coming in, or a longer name", () => {
    expect(
      inBudget([
        { name: "Child maintenance", category: "income" },
        { name: "Rent", category: "other", isIncome: true },
        { name: "Water softener", category: "bills" },
      ]),
    ).toEqual([]);
  });
});

describe("rows that only look like a listed cost", () => {
  it.each([
    ["Shoes", "children"],
    ["Phone", "children"],
    ["Dentist", "children"],
    ["Food", "Pets"],
    ["Rent", "Storage unit"],
    ["Gas", "Car"],
    ["Holiday", "savings"],
    ["Christmas", "savings"],
  ])("%s in %s ticks nothing off", (name, category) => {
    expect(inBudget([{ name, category }])).toEqual([]);
  });
});

it.each([
  ["Rent", "Housing", ["Rent or mortgage"]],
  ["Holiday", "Savings", []],
  ["Shoes", "Children", []],
])("%s under %s, with a capital, reads as the same category", (name, category, expected) => {
  expect(inBudget([{ name, category }])).toEqual(expected);
});

const toAdd = (typing: string, entries: Array<{ name: string; category: string }> = []) =>
  budgetPicksToAdd({ ticked: new Set(["Water"]), own: [], typing }, entries, true).map(
    (item) => item.label,
  );

describe("what is typed but not on the list yet", () => {
  it("is added with the ticks, once", () => {
    expect(toAdd(" Cello hire ")).toEqual(["Water", "Cello hire"]);
    expect(toAdd("water bill")).toEqual(["Water"]);
    expect(toAdd("  ")).toEqual(["Water"]);
  });

  it("is left out when the budget already has it", () => {
    expect(toAdd("cello hire", [{ name: "Cello hire", category: "expenses" }])).toEqual(["Water"]);
  });
});

describe("ticking", () => {
  const groups = budgetPickGroups([{ name: "Rent", category: "housing" }], true);

  it("adds only what is ticked and not in the budget, in the order of the list", () => {
    const ticked = new Set(["Groceries", "Rent or mortgage", "Water"]);
    expect(pickedBudgetItems(groups, ticked).map((item) => item.label)).toEqual([
      "Water",
      "Groceries",
    ]);
    expect(pickedBudgetItems(groups, NO_BUDGET_PICKS.ticked)).toEqual([]);
  });

  it("select all takes the costs the budget lacks, and clear all takes only that section away", () => {
    const start = { ...NO_BUDGET_PICKS, ticked: new Set(["Fuel"]) };
    const home = withBudgetPickGroup(start, groupOf(groups, "home"), true);
    expect([...home.ticked]).toEqual(["Fuel", "Home insurance"]);
    expect([...withBudgetPickGroup(home, groupOf(groups, "home"), false).ticked]).toEqual(["Fuel"]);
    expect([...start.ticked]).toEqual(["Fuel"]);
  });

  it("counts a section's ticks and what is left to tick, leaving out what the budget has", () => {
    const home = groupOf(groups, "home");
    expect(budgetPickGroupTicks(home, new Set(["Rent or mortgage"]))).toEqual({
      ticked: 0,
      open: 1,
    });
    expect(budgetPickGroupTicks(home, new Set(["Home insurance"]))).toEqual({ ticked: 1, open: 0 });
  });

  it("takes one tick away and leaves the others", () => {
    expect([...withBudgetPicks(new Set(["Fuel", "Water"]), ["Fuel"], false)]).toEqual(["Water"]);
  });
});

describe("a cost the person types", () => {
  it.each([
    ["Gas", "bills", "Electricity"],
    ["Birthdays", "expenses", "Christmas"],
    ["Dentist", "expenses", "Glasses"],
    ["Dog insurance", "bills", "Cat insurance"],
    ["Train fares", "expenses", "Bus fares"],
  ])(
    "with %s saved in %s, %s is a cost of its own until it is saved too",
    (name, category, typed) => {
      const entries = [{ name, category }];
      const { picks, ...rest } = withOwnBudgetPick(NO_BUDGET_PICKS, entries, true, typed);
      expect(rest).toEqual({ group: "own", label: typed, inBudget: false });
      const names = (rows: typeof entries) =>
        pickedBudgetItems(budgetPickGroups(rows, true, picks.own), picks.ticked).map(
          (i) => i.label,
        );
      expect(names(entries)).toEqual([typed]);
      expect(names([...entries, { name: typed, category: "expenses" }])).toEqual([]);
    },
  );

  it("keeps the names they typed as they typed them", () => {
    const own = groupOf(budgetPickGroups([], true, ["Allotment", "Netflix"]), "own");
    expect(budgetPickNames(own)).toBe("Allotment, Netflix");
  });

  it("is ticked in a section of its own and saved as a flexible monthly expense", () => {
    const { picks, ...rest } = withOwnBudgetPick(NO_BUDGET_PICKS, [], true, "  Allotment ");
    expect(rest).toEqual({ group: "own", label: "Allotment", inBudget: false });
    const groups = budgetPickGroups([], true, picks.own);
    expect(pickedBudgetItems(groups, picks.ticked).map((item) => item.entry)).toEqual([
      {
        name: "Allotment",
        amount: 0,
        category: "expenses",
        frequency: "monthly",
        isIncome: false,
        isPrimaryIncome: false,
        isEssential: false,
        notes: null,
        isDefault: false,
      },
    ]);
  });

  it("ticks the listed cost when it is the same one", () => {
    const { picks, group, label } = withOwnBudgetPick(NO_BUDGET_PICKS, [], true, "petrol");
    expect([group, label]).toEqual(["travel", "Fuel"]);
    expect([...picks.ticked]).toEqual(["Fuel"]);
    expect(picks.own).toEqual([]);
  });

  it("ticks its own earlier cost again rather than listing it twice", () => {
    const once = withOwnBudgetPick(NO_BUDGET_PICKS, [], true, "Allotment").picks;
    const cleared = { ...once, ticked: new Set<string>() };
    const again = withOwnBudgetPick(cleared, [], true, "allotment").picks;
    expect(again.own).toEqual(["Allotment"]);
    expect([...again.ticked]).toEqual(["Allotment"]);
  });

  it.each([
    ["a listed one", "Council tax bill", "Council tax"],
    ["one of their own", "Boat mooring", "Boat mooring"],
  ])("changes nothing when the budget already has it: %s", (_, typed, label) => {
    const entries = [
      { name: "Council tax", category: "bills" },
      { name: "Boat mooring", category: "Boat" },
    ];
    const result = withOwnBudgetPick(NO_BUDGET_PICKS, entries, true, typed);
    expect(result).toMatchObject({ label, inBudget: true });
    expect(result.picks).toEqual(NO_BUDGET_PICKS);
  });
});

describe("a closed section's line", () => {
  it("names every cost, keeping the capitals of MOT and Christmas", () => {
    const groups = budgetPickGroups([], true);
    expect(budgetPickNames(groupOf(groups, "travel"))).toBe(
      "Fuel, car insurance, car tax, MOT and car repairs, bus and train fares",
    );
    expect(budgetPickNames(groupOf(groups, "occasional"))).toBe(
      "Birthdays and Christmas, holidays, dentist and glasses, gym or sports",
    );
  });
});

import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { AccountLinkNotice } from "../AccountLinkNotice/AccountLinkNotice";
import { BudgetCategoryList } from "./BudgetCategoryList";
import type { BudgetCategoryListProps } from "./BudgetCategoryList";

const Stateful = (args: BudgetCategoryListProps) => {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <BudgetCategoryList
      {...args}
      openCategory={open}
      onToggleCategory={(cat) => setOpen((prev) => (prev === cat ? null : cat))}
    />
  );
};

const meta: Meta<typeof BudgetCategoryList> = {
  title: "3. Patterns/Budget/BudgetCategoryList",
  component: BudgetCategoryList,
  parameters: { layout: "padded" },
  args: {
    categories: ["housing", "bills", "expenses", "savings", "income", "transport", "pets"],
    entries: sampleBudgetEntries(),
    // The sample's spending rows, without its 250 of savings: 1,150 + 168 + 130 + 32 + 18 + 380 + 140 + 90 + 160 + 28
    // + 120 + 75 = 2,491.
    goingOut: 2491,
    openCategory: null,
    renderEntries: (cat: string) => <p>Entries for {cat}</p>,
    onAddCategory: fn(),
  },
  render: (args) => <Stateful {...args} />,
};

export default meta;
type Story = StoryObj<typeof BudgetCategoryList>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const housing = canvas.getAllByTestId("budget-category-housing")[0];
    if (!housing) {
      throw new Error("Housing row missing");
    }
    await userEvent.click(housing);
    await expect(housing).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getAllByText("Entries for housing")[0]).toBeDefined();
    // Income is money in, so it is not a row here.
    await expect(canvas.queryAllByTestId("budget-category-income")).toHaveLength(0);
  },
};

/** The housing row names how you pay for housing under its name. */
export const WithHousingMeta: Story = {
  args: { metaFor: (cat: string) => (cat === "housing" ? "Renting" : undefined) },
  play: async ({ canvasElement }) => {
    const housing = within(canvasElement).getAllByTestId("budget-category-housing")[0];
    if (!housing) {
      throw new Error("Housing row missing");
    }
    await expect(within(housing).getByText("Renting")).toBeDefined();
  },
};

/** A mortgage holder's housing row links to the mortgage page in place of opening. */
export const WithHousingLink: Story = {
  args: {
    metaFor: (cat: string) => (cat === "housing" ? "Mortgage" : undefined),
    hrefFor: (cat: string) =>
      cat === "housing" ? { to: "/app/mortgage", page: "mortgage page" } : undefined,
  },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getAllByRole("link", { name: /open the mortgage page$/ })[0];
    await expect(link).toHaveAttribute("href", "/app/mortgage");
  },
};

export const FewCategories: Story = {
  // Mortgage 1,150 + council tax 168 + energy 130 = 1,448.
  args: {
    entries: sampleBudgetEntries().slice(0, 4),
    categories: ["housing", "income"],
    goingOut: 1448,
  },
};

/** A pressed slice is thicker, with its figures in the middle and its row marked. */
export const SliceChosen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const slice of canvas.getAllByTestId("budget-ring-hit-housing")) {
      await userEvent.click(slice);
    }
    await expect(canvas.getAllByTestId("budget-ring-middle")[0]).toHaveTextContent(
      /^Housing£[\d,]+\d+% of going out$/,
    );
  },
};

/** The person's own categories, listed once Other is open. */
export const OtherOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const other of canvas.getAllByTestId("budget-group-other")) {
      await userEvent.click(other);
    }
    await expect(canvas.getAllByTestId("budget-ring-middle")[0]).toHaveTextContent(/^Other£/);
    await expect(canvas.getAllByRole("button", { name: /^Pets/ })[0]).toHaveTextContent("£28");
  },
};

/** "Edit budget" on the section's heading row, the page's one edit action (owner item 30). */
export const WithEditBudget: Story = {
  args: { onEditBudget: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: "Edit budget" })[0]);
    await expect(args.onEditBudget).toHaveBeenCalled();
  },
};

/** Layout A ledger with an inset paper suggestion slip under its category row. */
export const WithSuggestion: Story = {
  args: {
    noticeFor: (cat: string) =>
      cat === "savings" ? (
        <AccountLinkNotice
          offer={{
            rowId: ["row", "cash", "isa"].join("-"),
            rowName: "Cash ISA",
            accountName: "Cash ISA",
            monthly: 300,
            link: "savings",
          }}
          onKeep={fn()}
          onLink={fn(async () => undefined)}
        />
      ) : null,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tile = canvasElement.querySelector(
      '[data-list-row] [data-domain="budget"][data-size="32"]',
    );
    await expect(tile).not.toBeNull();
    const note = canvas.getAllByRole("note")[0];
    if (!note) {
      throw new Error("Suggestion slip missing");
    }
    const buttons = Array.from(note.querySelectorAll("button"));
    await expect(buttons.map((b) => b.textContent)).toEqual([
      "Link to Cash ISA",
      "Keep my own figure",
    ]);
    const row = canvas.getAllByTestId("budget-category-savings")[0];
    if (!row) {
      throw new Error("Savings row missing");
    }
    // The amount sits in its own right-aligned column: a whole-pound figure, tabular and bold.
    const figure = within(row).getByTestId("budget-amount-savings");
    await expect(figure.textContent ?? "").toMatch(/^£[\d,]+$/);
    await expect(getComputedStyle(figure).textAlign).toBe("right");
    await expect(getComputedStyle(figure).fontVariantNumeric).toContain("tabular-nums");
  },
};

export const WithSuggestionDark: Story = {
  ...WithSuggestion,
  globals: { theme: "dark" },
};

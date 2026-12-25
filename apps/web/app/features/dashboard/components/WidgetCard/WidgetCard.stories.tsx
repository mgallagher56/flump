import { HOME_SECTION_ORDER } from "@flump/api-contract";
import { HOME_SECTION } from "@flump/copy/homeCards";
import { homeGridSpans } from "@flump/copy/homeGrid";
import { selectHomeCardLines } from "@flump/finance-engine";
import type { FigureWorking } from "@flump/finance-engine";
import { PiggyBank } from "@flump/icons/web";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { Children, isValidElement } from "react";
import type { ReactNode } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { homeCardLineViews } from "../../homeCardLines";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { boardGrid, boardRoom, boardSlot } from "../HomeBoard/HomeBoard.styles";
import { WidgetCard } from "./WidgetCard";

/** Cards in their places, as Home sets them. */
const Board = ({ children }: { children: ReactNode }) => {
  const cards = Children.toArray(children);
  const spans = homeGridSpans(
    cards.map(() => ({ isChart: false, isWide: false })),
    2,
  );
  return (
    <div className={boardRoom()}>
      <ul className={boardGrid()}>
        {cards.map((card, i) => {
          const span = spans[i];
          return (
            <li
              className={boardSlot({ narrowColumns: span?.columns, narrowRows: span?.rows })}
              data-wide={span?.columns === 2 ? "" : undefined}
              key={isValidElement(card) ? card.key : i}
            >
              {card}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const meta: Meta<typeof WidgetCard> = {
  title: "3. Patterns/Dashboard/WidgetCard",
  component: WidgetCard,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <Board>
        <Story />
      </Board>
    ),
  ],
  args: {
    id: "savings",
    title: "Savings",
    icon: PiggyBank,
    label: "Savings and investments",
    colour: SECTION_COLOURS.savings,
    figure: "£12,000",
    line: "Across your savings and investment accounts.",
    link: { to: "/app/savings", label: "Open savings" },
  },
};

export default meta;
type Story = StoryObj<typeof WidgetCard>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const WithFigure: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("£12,000")[0]).toBeDefined();
    await expect(canvas.getAllByRole("link", { name: /Open savings/ })[0]).toBeDefined();
  },
};

const savingsGraph = (months: ReadonlyArray<number>, monthlyContribution: number | null) =>
  homeCardLineViews(
    selectHomeCardLines({
      accounts: [{ id: "isa", type: "Saving", balance: 12_000, monthlyContribution }],
      details: months.map((value, i) => ({ accountId: "isa", year: 2026, month: 12 - i, value })),
      currentMonth: "2026-12",
      checkedIn: true,
      debts: [],
      asOf: new Date("2026-12-24T12:00:00Z"),
      workplacePensionMonthly: 0,
    }),
  ).savings;

const phoneWidth = css({ width: "358px" });

export const WithGraph: Story = {
  args: { graph: savingsGraph([12_000, 11_600, 11_300, 10_700, 10_500, 10_100, 9800], 250) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("£15,000 in Dec 2027")[0]).toBeVisible();
    await expect(
      canvas.getAllByRole("img", {
        name: "Savings and investments from £9,800 in June 2026 to £12,000 now. Estimate: £15,000 in December 2027.",
      })[0],
    ).toBeVisible();
  },
};

export const WithGraphSideBySide: Story = {
  args: WithGraph.args,
  decorators: [
    (Story) => (
      <div className={phoneWidth}>
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <Board>
      <WidgetCard {...args} />
      <WidgetCard
        {...args}
        colour={SECTION_COLOURS.debt}
        id="debt"
        figure="December 2028"
        label="Debt-free date (estimate)"
        link={{ to: "/app/debt", label: "Open cards and loans" }}
        title="Cards and loans"
      />
    </Board>
  ),
  play: async ({ canvasElement }) => {
    const edges = (id: string) => {
      const box = canvasElement.querySelector(`#widget-card-${id}-graph`)?.getBoundingClientRect();
      return [Math.round(box?.top ?? 0), Math.round(box?.bottom ?? -1)];
    };
    await expect(edges("savings")).toEqual(edges("debt"));
  },
};

export const WithGraphNoHistory: Story = {
  args: { graph: savingsGraph([12_000], 250) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-line="recorded"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-line="estimate"]')).not.toBeNull();
  },
};

export const WithGraphOfPennies: Story = {
  args: { graph: savingsGraph([12_000, 11_999.99, 11_999.98], 0.01) },
  play: async ({ canvasElement }) => {
    const points = canvasElement.querySelector('[data-line="estimate"]')?.getAttribute("points");
    const heights = (points ?? "").split(" ").map((p) => Number(p.split(",")[1]));
    await expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.1);
  },
};

export const NotSet: Story = {
  args: { figure: null, line: "Add a savings account to see your balance here." },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("Not set")[0]).toBeDefined();
  },
};

/** Each section in its own colour: a top edge and an icon tile, never a status colour. */
export const EverySection: Story = {
  render: () => (
    <Board>
      {HOME_SECTION_ORDER.map((key) => (
        <WidgetCard
          figure="£12,000"
          icon={WIDGET_ICONS[key]}
          colour={SECTION_COLOURS[key]}
          id={key}
          key={key}
          label="A saved figure"
          line="One line about the figure."
          link={{ to: `/app/${key}`, label: `Open ${HOME_SECTION[key].label.toLowerCase()}` }}
          title={HOME_SECTION[key].label}
        />
      ))}
    </Board>
  ),
  play: async ({ canvasElement }) => {
    const colours = Array.from(canvasElement.querySelectorAll("[data-section-colour]")).map((el) =>
      el.getAttribute("data-section-colour"),
    );
    // The decorator draws light and dark side by side: seven distinct colours in each.
    await expect(new Set(colours).size).toBe(HOME_SECTION_ORDER.length);
  },
};

export const PointerLit: Story = {
  play: async ({ canvasElement }) => {
    const cards = Array.from(
      canvasElement.querySelectorAll<HTMLElement>("[data-section-card='savings']"),
    );
    await expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      await expect(getComputedStyle(card, "::before").opacity).toBe("0");
      card.style.setProperty("--light-x", "68%");
      card.style.setProperty("--light-y", "30%");
      card.dataset.pointerLit = "true";
      await expect(card.dataset.pointerLit).toBe("true");
      await waitFor(() => expect(getComputedStyle(card, "::before").opacity).toBe("1"));
    }
  },
};

export const FocusLit: Story = {
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector<HTMLElement>("[data-section-card='savings']");
    await expect(card).toBeTruthy();
    await userEvent.tab();
    const link = canvasElement.querySelector<HTMLElement>(
      "[data-testid='widget-card-savings-link']",
    );
    await expect(document.activeElement).toBe(link);
    await expect(card?.dataset.pointerLit).toBeUndefined();
    await expect(card?.matches(":has(:focus-visible)")).toBe(true);
  },
};

export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector<HTMLElement>("[data-section-card='savings']");
    await expect(card).not.toBeNull();
    card.dataset.pointerLit = "true";
    await userEvent.tab();
    await expect(card.getAttribute("class")).toContain("highContrast:[&[data-card]]:bg-i_none");
    const forced = window.matchMedia("(forced-colors: active)").matches;
    await expect(getComputedStyle(card).backgroundImage === "none").toBe(forced);
    await expect(getComputedStyle(card, "::before").display === "none").toBe(forced);
  },
};

// The shape the engine's savings total builds (selectSavingsTotals), which Home's savings card shows.
const cardWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "total savings",
  parts: [
    { labelKey: "s1", label: "Cash ISA", sign: "+", amount: 8000 },
    { labelKey: "s2", label: "Easy Saver", sign: "+", amount: 4000 },
  ],
  total: 12_000,
  resultLabel: "in savings in total",
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How total savings is worked out",
  })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "widget-card-savings-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Cash ISA £8,000");
  await expect(dialog).toHaveTextContent("=equals Total savings £12,000");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { working: cardWorking },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };

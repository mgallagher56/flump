import type { FigureWorking } from "@flump/finance-engine";
import { PiggyBank } from "@flump/icons/web";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SampleModeProvider } from "~/context/SampleModeContext";
import { SECTION_PRIORITY } from "../../sectionOrder";
import { WIDGET_ICONS } from "../../widgetIcons";
import { SECTION_COPY } from "../WidgetVisibilityPanel";
import { WidgetCard } from "./WidgetCard";

const meta: Meta<typeof WidgetCard> = {
  title: "3. Patterns/Dashboard/WidgetCard",
  component: WidgetCard,
  parameters: { layout: "padded" },
  args: {
    id: "savings",
    title: "Savings",
    icon: PiggyBank,
    label: "Savings and investments",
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

export const NotSet: Story = {
  args: { figure: null, line: "Add a savings account to see your balance here." },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("Not set")[0]).toBeDefined();
  },
};

export const LockedInSandbox: Story = {
  decorators: [
    (Story) => (
      <SampleModeProvider value>
        <Story />
      </SampleModeProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryAllByRole("link")).toHaveLength(0);
    await expect(canvas.getAllByRole("img", { name: "Locked in this example" })[0]).toBeDefined();
  },
};

const grid = css({
  display: "grid",
  gap: "4",
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
  maxWidth: "56rem",
});

/** Each section in its own colour: a top edge and an icon tile, never a status colour. */
export const EverySection: Story = {
  render: () => (
    <div className={grid}>
      {SECTION_PRIORITY.map((key) => (
        <WidgetCard
          figure="£12,000"
          icon={WIDGET_ICONS[key]}
          id={key}
          key={key}
          label="A saved figure"
          line="One line about the figure."
          link={{ to: `/app/${key}`, label: `Open ${SECTION_COPY[key].label.toLowerCase()}` }}
          title={SECTION_COPY[key].label}
        />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const colours = Array.from(canvasElement.querySelectorAll("[data-section-colour]")).map((el) =>
      el.getAttribute("data-section-colour"),
    );
    // The decorator draws light and dark side by side: seven distinct colours in each.
    await expect(new Set(colours).size).toBe(SECTION_PRIORITY.length);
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

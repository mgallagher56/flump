import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { JourneySample } from "./JourneySample";

const column = css({ display: "grid", gap: "6", maxWidth: "560px" });

const STOPS = [
  "accounts",
  "budget",
  "pay",
  "savings-and-pension",
  "debt-and-borrowing",
  "picture",
] as const;

/** All six samples, one below the other, at a sample column's width. */
const AllSamples = () => (
  <div className={column}>
    {STOPS.map((stop) => (
      <JourneySample key={stop} stop={stop} />
    ))}
  </div>
);

const meta: Meta<typeof AllSamples> = {
  title: "3. Patterns/Marketing/JourneySample",
  component: AllSamples,
  // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
  decorators: [
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
  ],
  parameters: { layout: "padded" },
  tags: ["visual"],
};

export default meta;
type Story = StoryObj<typeof AllSamples>;

const assertSamples: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByText("Example")).toHaveLength(6);
  await expect(canvas.getByRole("article", { name: "Example payslip" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertSamples };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertSamples,
};

/** The budget sample alone, at a sample column's width. */
const BudgetOnly = () => (
  <div className={column}>
    <JourneySample stop="budget" />
  </div>
);

/**
 * Pointing at a legend row lights its part of the bar and shows its readout; the dashed box is
 * named "Left over" in the legend. The rows are plain list items, never tab stops.
 */
const assertBudgetHover: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Left over")).toBeVisible();
  await expect(canvas.queryAllByRole("button")).toHaveLength(0);
  const groceries = canvas.getByText("Groceries").parentElement;
  if (groceries) {
    await userEvent.hover(groceries);
  }
  const readout = canvasElement.querySelector("[data-budget-readout]");
  await expect(readout?.textContent).toMatch(/^Groceries, £/);
};

export const BudgetHoveredLight: Story = {
  globals: { theme: "light" },
  render: () => <BudgetOnly />,
  play: assertBudgetHover,
};

export const BudgetHoveredDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  render: () => <BudgetOnly />,
  play: assertBudgetHover,
};

/** The Pay page's set piece alone, at a set piece's width. */
const PaySetPiece = () => (
  <div className={column}>
    <JourneySample setPiece stop="pay" />
  </div>
);

/** Both shows the payslip and the self-employed example; PAYE, the payslip alone. */
const assertPaySwitch: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("radio", { name: "PAYE" })).toBeChecked();
  await expect(
    canvas.queryByRole("article", { name: "Example self-employed tax bill" }),
  ).toBeNull();
  await userEvent.click(canvas.getByRole("radio", { name: "Both" }));
  await expect(canvas.getByRole("article", { name: "Example payslip" })).toBeVisible();
  await expect(
    canvas.getByRole("article", { name: "Example self-employed tax bill" }),
  ).toBeVisible();
};

// Not yet in the visual set: their baselines come from the Docker run (AGENTS.md section 5).
export const PaySetPieceLight: Story = {
  globals: { theme: "light" },
  render: () => <PaySetPiece />,
  play: assertPaySwitch,
  tags: ["!visual"],
};

export const PaySetPieceDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  render: () => <PaySetPiece />,
  play: assertPaySwitch,
  tags: ["!visual"],
};

/** The Savings and retirement set piece: the savings line, the pension pot and an estimate. */
const SavingsSetPiece = () => (
  <div className={column}>
    <JourneySample setPiece stop="savings-and-pension" />
  </div>
);

const assertSavingsSetPiece: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Pension pot")).toBeVisible();
  await expect(canvas.getByText("Estimated pot in 30 years")).toBeVisible();
};

export const SavingsSetPieceLight: Story = {
  globals: { theme: "light" },
  render: () => <SavingsSetPiece />,
  play: assertSavingsSetPiece,
  tags: ["!visual"],
};

export const SavingsSetPieceDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  render: () => <SavingsSetPiece />,
  play: assertSavingsSetPiece,
  tags: ["!visual"],
};

/** The other set pieces a visitor can change, one below the other, each with its slider moved. */
const TriedSetPieces = () => (
  <div className={column}>
    <JourneySample setPiece stop="accounts" />
    <JourneySample setPiece stop="budget" />
    <JourneySample setPiece stop="debt-and-borrowing" />
  </div>
);

const TRIED = [
  ["Home (your estimate)", 300_000],
  ["Groceries each month", 700],
  ["Extra a month", 200],
] as const;

const assertTried: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  for (const [name, value] of TRIED) {
    await fireEvent.change(canvas.getByRole("slider", { name }), {
      target: { value: String(value) },
    });
  }
  await expect(canvas.getByText("Short each month")).toBeVisible();
  await expect(canvas.getByText("Estimated with £200 a month more")).toBeVisible();
};

export const TriedSetPiecesLight: Story = {
  globals: { theme: "light" },
  render: () => <TriedSetPieces />,
  play: assertTried,
  tags: ["!visual"],
};

export const TriedSetPiecesDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  render: () => <TriedSetPieces />,
  play: assertTried,
  tags: ["!visual"],
};

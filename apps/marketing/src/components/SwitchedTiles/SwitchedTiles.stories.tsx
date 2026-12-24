import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { BUDGET_FOR_TWO, GROUP_EXPENSES } from "../../utils/switchedPages";
import { SwitchedTiles } from "./SwitchedTiles";

const meta: Meta<typeof SwitchedTiles> = {
  title: "3. Patterns/Marketing/SwitchedTiles",
  component: SwitchedTiles,
  tags: ["visual"],
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: { pages: [GROUP_EXPENSES] },
};

export default meta;
type Story = StoryObj<typeof SwitchedTiles>;

/** The one page under other addresses, to show a fuller row before the next pages exist. */
const rowOf = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...GROUP_EXPENSES,
    path: `/features/example-${index + 1}` as const,
  }));

const assertTiles =
  (count: number): Story["play"] =>
  async ({ canvasElement }) => {
    const list = within(canvasElement).getByRole("list", { name: "More Flump features" });
    await expect(within(list).getAllByRole("link", { name: "Group expenses" })).toHaveLength(count);
  };

/** One tile fills the row: it is never left alone beside a gap. */
export const Light: Story = { globals: { theme: "light" }, play: assertTiles(1) };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertTiles(1),
};

export const Two: Story = { args: { pages: rowOf(2) }, play: assertTiles(2) };

/** Different pages side by side: their names start on one line. */
export const EachPicture: Story = {
  args: { pages: [GROUP_EXPENSES, BUDGET_FOR_TWO] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "A budget for two" }),
    ).toBeVisible();
  },
};

export const Three: Story = { args: { pages: rowOf(3) }, play: assertTiles(3) };

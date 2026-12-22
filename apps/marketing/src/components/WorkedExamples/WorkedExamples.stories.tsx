import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { WorkedExamples } from "./WorkedExamples";

const meta: Meta<typeof WorkedExamples> = {
  title: "3. Patterns/Marketing/WorkedExamples",
  tags: ["visual"],
  component: WorkedExamples,
  decorators: [
    // The rest state, as with reduced motion: an example opens at once.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof WorkedExamples>;

/** Opens every example, so the picture shows each table, one column and two. */
const openAll: Story["play"] = async ({ canvasElement }) => {
  const list = within(canvasElement).getByRole("list", { name: "Worked examples" });
  for (const details of list.querySelectorAll("details")) {
    details.open = true;
  }
  await expect(within(list).getAllByRole("table")).toHaveLength(6);
};

export const Light: Story = { globals: { theme: "light" }, play: openAll };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: openAll,
};

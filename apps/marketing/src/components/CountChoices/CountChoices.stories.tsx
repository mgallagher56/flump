import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_COUNTED } from "../../utils/areaChartsExample";
import { CountChoices } from "./CountChoices";

const meta: Meta<typeof CountChoices> = {
  title: "3. Patterns/Marketing/CountChoices",
  component: CountChoices,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { choices: EXAMPLE_COUNTED, label: "What counts" },
};

export default meta;
type Story = StoryObj<typeof CountChoices>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByText("Always counted")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};

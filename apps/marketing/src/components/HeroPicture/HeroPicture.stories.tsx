import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect } from "storybook/test";
import { HeroPicture } from "./HeroPicture";

const meta: Meta<typeof HeroPicture> = {
  title: "3. Patterns/Marketing/HeroPicture",
  component: HeroPicture,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { page: "GroupExpensesPage" },
};

export default meta;
type Story = StoryObj<typeof HeroPicture>;

const assertContent: Story["play"] = async ({ canvasElement, args }) => {
  await expect(canvasElement.querySelector(`[data-hero-picture="${args.page}"]`)).toHaveTextContent(
    "Example",
  );
};

const dark = { globals: { theme: "dark" }, parameters: { backgrounds: { default: "dark" } } };

export const GroupExpensesLight: Story = { globals: { theme: "light" }, play: assertContent };
export const GroupExpensesDark: Story = { ...dark, play: assertContent };

export const SelfEmployedLight: Story = {
  args: { page: "SelfEmployedPage" },
  globals: { theme: "light" },
  play: assertContent,
};
export const SelfEmployedDark: Story = {
  ...dark,
  args: { page: "SelfEmployedPage" },
  play: assertContent,
};

export const ForTwoLight: Story = {
  args: { page: "ForTwoPage" },
  globals: { theme: "light" },
  play: assertContent,
};
export const ForTwoDark: Story = { ...dark, args: { page: "ForTwoPage" }, play: assertContent };

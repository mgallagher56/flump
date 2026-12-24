import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AiAppSetupCard } from "./AiAppSetupCard";

const meta: Meta<typeof AiAppSetupCard> = {
  title: "3. Patterns/AI connections/AiAppSetupCard",
  component: AiAppSetupCard,
  parameters: { layout: "padded" },
  args: {
    open: true,
    onOpenChange: fn(),
    serverUrl: "https://api.flump.example/mcp",
    guideUrl: "https://flump.example/features/ai-connection#setup",
  },
};

export default meta;
type Story = StoryObj<typeof AiAppSetupCard>;

export const Claude: Story = {};

export const ClaudeDark: Story = { globals: { theme: "dark" } };

/** Closed to its heading, as it starts once an app is approved. */
export const Closed: Story = { args: { open: false } };

/** An app set up from a settings file: no form, and the lines to copy. */
export const SettingsFile: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByLabelText("Your AI app"), "cursor");
    await expect(canvas.queryByTestId("ai-app-form")).toBeNull();
    await expect(canvas.getByTestId("ai-app-step-copy")).toHaveTextContent("mcpServers");
  },
};

/** At phone width the long commands wrap, with no sideways scroll. */
export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByLabelText("Your AI app"), "codex");
    const card = canvas.getByTestId("ai-app-setup");
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
  },
};

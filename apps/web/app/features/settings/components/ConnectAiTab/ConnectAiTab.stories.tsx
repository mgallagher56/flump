import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ConnectAiTab } from "./ConnectAiTab";

const meta: Meta<typeof ConnectAiTab> = {
  title: "3. Patterns/Settings/ConnectAiTab",
  component: ConnectAiTab,
  parameters: { layout: "padded" },
  args: {
    guideUrl: "https://flump.example/features/ai-connection#setup",
    serverUrl: "https://api.flump.example/mcp",
  },
};

export default meta;
type Story = StoryObj<typeof ConnectAiTab>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("heading", { level: 2, name: "Connect AI (preview)" }),
    ).toBeInTheDocument();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

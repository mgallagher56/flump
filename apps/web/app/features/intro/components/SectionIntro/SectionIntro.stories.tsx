import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { SectionIntro } from "./SectionIntro";

const meta: Meta<typeof SectionIntro> = {
  title: "3. Patterns/Intro/SectionIntro",
  component: SectionIntro,
  parameters: { layout: "fullscreen" },
  args: {
    sections: ["tax"],
    enabledPages: ["accounts", "tax"],
    introsSeen: ["tour"],
    onSeen: fn(async () => undefined),
    onAction: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof SectionIntro>;

export const SelfAssessment: Story = {
  play: async ({ args }) => {
    // The dialog fades in (slideUp from opacity 0), so wait for it to be seen.
    const dialog = await screen.findByRole("dialog", { name: "New to you: Self Assessment" });
    await waitFor(() => expect(dialog).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Add a first record" }));
    await expect(args.onSeen).toHaveBeenCalledWith(["tour", "tax"]);
    await expect(args.onAction).toHaveBeenCalledWith("tax");
  },
};

export const Mortgage: Story = {
  args: { sections: ["mortgage", "landlord"], enabledPages: ["mortgage", "landlord"] },
};

export const Invoicing: Story = {
  args: { sections: ["invoicing"], enabledPages: ["invoicing"] },
  globals: { theme: "dark" },
};

export const Dark: Story = { globals: { theme: "dark" } };

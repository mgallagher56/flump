import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StaySignedIn } from "./StaySignedIn";

const signedIn = (isKept: boolean) => ({
  router: { loaderData: { root: { webSignIn: { isKept, endsInMs: 1 } } } },
});

const meta: Meta<typeof StaySignedIn> = {
  title: "3. Patterns/Settings/StaySignedIn",
  component: StaySignedIn,
  parameters: { layout: "padded", ...signedIn(false) },
};

export default meta;
type Story = StoryObj<typeof StaySignedIn>;

export const Off: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const keep = await within(canvasElement).findByRole("switch", { name: /Keep me signed in/ });
    await expect(keep).not.toBeChecked();
  },
};

export const OffDark: Story = { ...Off, globals: { theme: "dark" } };

export const Kept: Story = { parameters: signedIn(true) };

import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { useState } from "react";
import { HomeLogo } from "../HomeLogo/HomeLogo";
import { NavDrawer } from "./NavDrawer";
import { navDrawerBody, navDrawerLink } from "./NavDrawer.styles";

const Demo = ({ side }: { side?: "left" | "right" }) => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open navigation menu
      </button>
      <NavDrawer
        footer={<span>Footer slot</span>}
        isOpen={open}
        logo={<HomeLogo decorative />}
        side={side}
        onClose={() => setOpen(false)}
      >
        <nav aria-label="Mobile navigation" className={navDrawerBody()}>
          <a className={navDrawerLink()} href="#calculators">
            Calculators
          </a>
          <a className={navDrawerLink()} href="#pricing">
            Pricing
          </a>
        </nav>
      </NavDrawer>
    </>
  );
};

const meta: Meta<typeof Demo> = {
  title: "3. Patterns/NavDrawer",
  component: Demo,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof Demo>;

const play: Story["play"] = async ({ canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await expect(body.getByRole("dialog")).toBeInTheDocument();
  // The page behind cannot scroll while the drawer is open (phone audit P11, P70).
  const page = canvasElement.ownerDocument.body;
  await expect(page).toHaveAttribute("data-scroll-locked");
  await userEvent.click(body.getByRole("button", { name: "Close navigation menu" }));
  // It slides out before it goes.
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
  await expect(page).not.toHaveAttribute("data-scroll-locked");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

/** From the left, where the web app's menu button is. */
export const FromTheLeft: Story = {
  args: { side: "left" },
  globals: { theme: "light" },
  play: async (context) => {
    const dialog = within(context.canvasElement.ownerDocument.body).getByTestId(
      "mobile-nav-drawer",
    );
    await waitFor(() => expect(Math.round(dialog.getBoundingClientRect().left)).toBe(0));
    await play(context);
  },
};

export const FromTheLeftDark: Story = { ...FromTheLeft, globals: { theme: "dark" } };

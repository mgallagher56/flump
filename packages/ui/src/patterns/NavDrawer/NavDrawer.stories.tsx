import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { useState } from "react";
import { HomeLogo } from "../HomeLogo/HomeLogo";
import { NavDrawer } from "./NavDrawer";
import { navDrawerBody, navDrawerLink } from "./NavDrawer.styles";

const Demo = () => {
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
  await expect(body.queryByRole("dialog")).toBeNull();
  await expect(page).not.toHaveAttribute("data-scroll-locked");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

/** Forced colours: the web app's panel material falls away to the system canvas. */
export const ForcedColours: Story = {
  globals: { theme: "light" },
  parameters: { chromatic: { forcedColors: "active" } },
  play,
};

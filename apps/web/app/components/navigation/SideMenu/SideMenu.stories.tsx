import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { expect, screen, userEvent, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { SideMenu } from "./SideMenu";

/** Collapsed as the head script leaves it, and open again when the story goes. */
const Collapsed = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    document.documentElement.setAttribute("data-side-menu-rail", "");
    return () => document.documentElement.removeAttribute("data-side-menu-rail");
  }, []);
  return children;
};

/** The menu tablets keep open beside the page, and the strip of icons it collapses to. */
const meta: Meta<typeof SideMenu> = {
  title: "3. Patterns/Navigation/SideMenu",
  component: SideMenu,
  tags: ["autodocs", "visual"],
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "tablet" } },
  // The menu is as tall as the page beside it, and there is no top bar here to sit under.
  decorators: [
    (Story) => (
      <div
        className={css({ height: "100dvh", "--app-header-offset": "0px" })}
        data-side-menu-place=""
      >
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof SideMenu>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const menu = within(canvasElement).getByRole("navigation", { name: "Main menu" });
    await userEvent.click(within(menu).getByRole("button", { name: "Debt and borrowing" }));
    await expect(within(menu).getByRole("link", { name: "Mortgage" })).toBeVisible();
    await expect(within(menu).queryByRole("link", { name: "Pension" })).toBeNull();
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
  },
};
export const OpenDark: Story = {
  ...Open,
  globals: { theme: "dark", viewport: { value: "tablet" } },
};

/** Every page's icon alone, nothing folded, with its name for screen readers and on focus. */
export const IconsOnly: Story = {
  decorators: [
    (Story) => (
      <Collapsed>
        <Story />
      </Collapsed>
    ),
  ],
  play: async ({ canvasElement }) => {
    const menu = within(canvasElement).getByRole("navigation", { name: "Main menu" });
    await expect(await within(menu).findByRole("link", { name: "Pension" })).toBeVisible();
    await expect(within(menu).getByRole("link", { name: "Mortgage" })).toBeVisible();
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
    within(menu).getByRole("link", { name: "Pension" }).focus();
    await expect(await screen.findByRole("tooltip")).toHaveTextContent("Pension");
    for (const link of within(menu).getAllByRole("link")) {
      await expect(link.scrollWidth).toBeLessThanOrEqual(link.clientWidth);
      await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  },
};
export const IconsOnlyDark: Story = {
  ...IconsOnly,
  globals: { theme: "dark", viewport: { value: "tablet" } },
};

/** Pages not open to the person yet say so in their names, for screen readers and on focus. */
export const IconsOnlyComingSoon: Story = {
  ...IconsOnly,
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={[]}>
        <Collapsed>
          <Story />
        </Collapsed>
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const menu = within(canvasElement).getByRole("navigation", { name: "Main menu" });
    const pension = await within(menu).findByRole("link", { name: "Pension Coming soon" });
    pension.focus();
    await expect(await screen.findByRole("tooltip")).toHaveTextContent("Pension: Coming soon");
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
  },
};

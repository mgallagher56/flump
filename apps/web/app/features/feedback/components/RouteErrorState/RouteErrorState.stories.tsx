import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { RouteErrorState } from "./RouteErrorState";

const meta: Meta<typeof RouteErrorState> = {
  title: "3. Patterns/Feedback/RouteErrorState",
  component: RouteErrorState,
  // The Storybook decorator renders every story side by side in Light and Dark by default.
  parameters: { layout: "padded" },
  args: { onRetry: fn() },
};

export default meta;
type Story = StoryObj<typeof RouteErrorState>;

export const Unavailable: Story = {
  args: { kind: "unavailable" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // The side-by-side theme decorator renders the story in each pane, so pick the first button.
    const [retry] = await canvas.findAllByRole("button", { name: "Try again" });
    await userEvent.click(retry);
    await expect(args.onRetry).toHaveBeenCalled();
  },
};

export const NotInvited: Story = {
  args: { kind: "not-invited", routeKey: "/app" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [contact] = await canvas.findAllByRole("link", { name: "Contact us by email" });
    const href = decodeURIComponent(contact.getAttribute("href") ?? "");
    await expect(href).toContain("mailto:");
    await expect(href).toContain("[/app]");
    await expect(href).not.toContain("body=");
  },
};

export const Retrying: Story = {
  args: { kind: "unavailable", retrying: true },
};

export const NotFound: Story = {
  args: { kind: "not-found", primaryHref: "/app/accounts", primaryLabel: "Back to accounts" },
  play: async ({ canvasElement }) => {
    const svg = canvasElement.querySelector('svg[data-scene="not-found-app"]');
    await expect(svg).not.toBeNull();
    await expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
    await expect(canvasElement.querySelector('[data-orb-emphasis="still"]')).not.toBeNull();
  },
};

export const NotFoundForcedColours: Story = {
  args: { kind: "not-found", primaryHref: "/app/accounts", primaryLabel: "Back to accounts" },
  parameters: { chromatic: { forcedColors: "active" } },
  play: async (context) => {
    await NotFound.play?.(context);
    const forced = window.matchMedia("(forced-colors: active)").matches;
    const orb = context.canvasElement.querySelector<HTMLElement>('[data-orb-emphasis="still"]');
    await expect(orb).not.toBeNull();
    await expect(getComputedStyle(orb).display === "none").toBe(forced);
  },
};

export const Unauthorised: Story = {
  args: { kind: "unauthorised", signInAction: "/logout" },
};

export const Unknown: Story = {
  args: { kind: "unknown" },
};

export const Server: Story = {
  args: { kind: "server", status: 503 },
};

export const RootDocumentHeading: Story = {
  args: {
    kind: "not-found",
    headingLevel: "h1",
    status: 404,
    primaryHref: "/",
    primaryLabel: "Go to the home page",
  },
};

/** A page in an area not open to the person yet (rollout flags): it says the area is coming soon. */
export const ComingSoon: Story = {
  args: {
    kind: "not-found",
    comingSoonArea: "Savings",
    primaryHref: "/",
    primaryLabel: "Back to home",
  },
};

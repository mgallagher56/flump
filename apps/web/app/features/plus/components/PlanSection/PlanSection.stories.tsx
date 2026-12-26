import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PlanSection } from "./PlanSection";

const meta: Meta<typeof PlanSection> = {
  title: "3. Patterns/Plus/PlanSection",
  tags: ["visual"],
  component: PlanSection,
  parameters: { layout: "padded" },
  args: {
    entitlements: {
      plus: true,
      until: "2027-01-16T12:00:00.000Z",
      source: "stripe",
      shared: false,
    },
    onManage: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PlanSection>;

export const StripePlus: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("plan-status")).toHaveTextContent("Paid until 16 January 2027");
    await userEvent.click(canvas.getByRole("button", { name: "Manage subscription" }));
    await expect(args.onManage).toHaveBeenCalledTimes(1);
  },
};

export const StripePlusDark: Story = { ...StripePlus, globals: { theme: "dark" } };

export const Free: Story = {
  args: { entitlements: { plus: false, until: null, source: null, shared: false } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "See Flump Plus" }),
    ).toHaveAttribute("href", "/app/plus");
  },
};

export const FreeDark: Story = { ...Free, globals: { theme: "dark" } };

export const NoEndDate: Story = {
  args: { entitlements: { plus: true, until: null, source: "manual", shared: false } },
};

export const PortalError: Story = { args: { manageOutcome: "failed" } };

export const AdminSwitchOff: Story = {
  args: {
    entitlements: { plus: false, until: null, source: null, shared: false },
    adminPlus: { checked: false, pending: false, failed: false, onToggle: fn() },
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch", { name: "Give this account Plus" });
    await expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await expect(args.adminPlus?.onToggle).toHaveBeenCalledWith(true);
  },
};

export const AdminSwitchOffDark: Story = { ...AdminSwitchOff, globals: { theme: "dark" } };

export const AdminSwitchOn: Story = {
  args: {
    entitlements: { plus: true, until: null, source: "manual", shared: false },
    adminPlus: { checked: true, pending: false, failed: false, onToggle: fn() },
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch", { name: "Give this account Plus" });
    await expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await expect(args.adminPlus?.onToggle).toHaveBeenCalledWith(false);
  },
};

export const AdminSwitchOnDark: Story = { ...AdminSwitchOn, globals: { theme: "dark" } };

export const AdminSwitchError: Story = {
  args: {
    entitlements: { plus: false, until: null, source: null, shared: false },
    adminPlus: { checked: false, pending: false, failed: true, onToggle: fn() },
  },
};

export const AdminSwitchSignInAgain: Story = {
  tags: ["!visual"],
  args: {
    entitlements: { plus: false, until: null, source: null, shared: false },
    adminPlus: {
      checked: false,
      pending: false,
      failed: true,
      signInAgain: true,
      onToggle: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: "Sign in again" }),
    ).toBeVisible();
  },
};

export const AdminSwitchSignInAgainDark: Story = {
  tags: ["!visual"],
  ...AdminSwitchSignInAgain,
  globals: { theme: "dark" },
};

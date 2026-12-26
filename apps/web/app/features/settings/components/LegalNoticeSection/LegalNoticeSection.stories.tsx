import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { LegalNoticeSection } from "./LegalNoticeSection";

const checked = {
  document: "terms" as const,
  version: "0.2",
  effectiveFrom: "2026-12-25",
  summary: "The AI connection can propose changes, and you are responsible for those you save.",
  mailConfigured: true,
  dryRun: true,
  pending: 42,
  sent: 0,
  skipped: 0,
  failed: 0,
  remaining: 42,
};

const meta: Meta<typeof LegalNoticeSection> = {
  title: "3. Patterns/Settings/LegalNoticeSection",
  tags: ["visual"],
  component: LegalNoticeSection,
  parameters: { layout: "padded" },
  args: { result: null, error: null, pending: false, onCheck: fn(), onSend: fn() },
};

export default meta;
type Story = StoryObj<typeof LegalNoticeSection>;

export const Start: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Check who gets it" }));
    await expect(args.onCheck).toHaveBeenCalledWith("terms");
  },
};

export const StartDark: Story = { ...Start, globals: { theme: "dark" } };

export const Confirm: Story = {
  args: { result: checked },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("legal-notice-count")).toHaveTextContent(
      "42 people will get this email.",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Send to 42 people" }));
    await expect(args.onSend).toHaveBeenCalledWith("terms");
  },
};

export const ConfirmDark: Story = { ...Confirm, globals: { theme: "dark" } };

export const Sent: Story = {
  args: { result: { ...checked, dryRun: false, sent: 20, skipped: 1, failed: 0, remaining: 21 } },
};

export const SentDark: Story = { ...Sent, globals: { theme: "dark" } };

export const EmailOff: Story = {
  args: { result: { ...checked, mailConfigured: false }, error: "mail_not_configured" },
};

export const EmailOffDark: Story = { ...EmailOff, globals: { theme: "dark" } };

export const SignInAgain: Story = {
  tags: ["!visual"],
  args: { error: "recent_login_required" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: "Sign in again" }),
    ).toBeVisible();
  },
};

export const SignInAgainDark: Story = {
  tags: ["!visual"],
  ...SignInAgain,
  globals: { theme: "dark" },
};

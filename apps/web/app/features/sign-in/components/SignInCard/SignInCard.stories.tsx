import { SIGNED_OUT_BECAUSE } from "@flump/copy/signOut";
import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import { SignInCard } from "./SignInCard";

const meta: Meta<typeof SignInCard> = {
  title: "3. Patterns/Sign in/SignInCard",
  component: SignInCard,
  // No site key, so Cloudflare's script is never loaded here.
  args: {
    email: null,
    sentAt: null,
    isSentAgain: false,
    busy: null,
    returnTo: "/app",
    siteKey: "",
    marketingOrigin: "https://flump.io",
  },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story, action: async () => null }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof SignInCard>;

export const AskForCode: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const email = await within(canvasElement).findByRole("textbox", { name: /Email address/ });
    await expect(email).toHaveAttribute("type", "email");
  },
};

export const SignedOutUnused: Story = {
  args: { notice: SIGNED_OUT_BECAUSE.unused },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText(/because Flump was not used for 15 minutes/),
    ).toBeVisible();
  },
};

export const AskForCodeDark: Story = { ...AskForCode, globals: { theme: "dark" } };

/** While there are examples to look around with. */
export const WithExamples: Story = {
  args: { aside: { label: "Look around with an example", href: "/example" } },
  play: async ({ canvasElement }) => {
    const link = await within(canvasElement).findByRole("link", { name: /Look around/ });
    await expect(link).toHaveAttribute("href", "/example");
  },
};

export const WithExamplesDark: Story = { ...WithExamples, globals: { theme: "dark" } };

export const TypeCode: Story = {
  tags: ["visual"],
  args: { email: "someone@example.com" },
  play: async ({ canvasElement }) => {
    const code = await within(canvasElement).findByRole("textbox", { name: /6-digit code/ });
    await expect(code).toHaveFocus();
  },
};

export const TypeCodeDark: Story = { ...TypeCode, globals: { theme: "dark" } };

export const WrongCode: Story = {
  args: { email: "someone@example.com", reply: { problem: "code_refused" } },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText(/That code did not work/)).toBeVisible();
  },
};

export const WrongCodeDark: Story = { ...WrongCode, globals: { theme: "dark" } };

export const TooManyTries: Story = {
  args: { reply: { problem: "too_many" } },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole("alert")).toHaveTextContent(/Too many/);
  },
};

export const TooManyTriesDark: Story = { ...TooManyTries, globals: { theme: "dark" } };

export const NewCodeSent: Story = {
  args: { email: "someone@example.com", sentAt: 2, isSentAgain: true },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole("status")).toHaveTextContent(
      /newest email/,
    );
  },
};

export const Sending: Story = {
  args: { busy: "send" },
  play: async ({ canvasElement }) => {
    const button = await within(canvasElement).findByRole("button", { name: "Continue" });
    await expect(button).toHaveAttribute("aria-busy", "true");
  },
};

/** A long address wraps inside the card on a phone. */
export const LongAddressPhone: Story = {
  args: { email: `${"a.very.long.name.".repeat(4)}someone@example.com` },
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("heading", { name: "Check your email" });
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

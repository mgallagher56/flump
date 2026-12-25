import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, userEvent, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { loadLateParts } from "../../utils/pageChunk";
import { AreaPage } from "./AreaPage";

const meta: Meta<typeof AreaPage> = {
  title: "6. Pages/Marketing/AreaPage",
  tags: ["visual"],
  component: AreaPage,
  decorators: [
    // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
    (Story) => (
      <HelmetProvider>
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      </HelmetProvider>
    ),
  ],
  loaders: [async () => ({ late: await loadLateParts() })],
  parameters: { layout: "fullscreen" },
  args: { area: "accounts" },
};

export default meta;
type Story = StoryObj<typeof AreaPage>;

const assertAccounts: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "Accounts and net worth" }),
  ).toBeVisible();
  await expect(canvas.getByRole("link", { current: "page", name: /Accounts/ })).toBeVisible();
  // The sample switches household, as on the preview page.
  const homeowner = canvas.getByRole("button", { name: "Paying a mortgage" });
  await userEvent.click(homeowner);
  await expect(homeowner).toHaveAttribute("aria-pressed", "true");
};

export const Light: Story = { globals: { theme: "light" }, play: assertAccounts };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertAccounts,
};

const assertSavings: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "Savings and retirement" }),
  ).toBeVisible();
};

export const SavingsLight: Story = {
  args: { area: "savings-and-pension" },
  globals: { theme: "light" },
  play: assertSavings,
};

export const SavingsDark: Story = {
  args: { area: "savings-and-pension" },
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertSavings,
};

const assertPay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "Income and take-home pay" }),
  ).toBeVisible();
  // The set piece: the journey's payslip, tagged as an example.
  await expect(canvas.getByTestId("area-set-piece")).toBeVisible();
  await expect(canvas.getByRole("link", { current: "page", name: /Income/ })).toBeVisible();
};

export const PayLight: Story = {
  args: { area: "pay" },
  globals: { theme: "light" },
  play: assertPay,
};

export const PayDark: Story = {
  args: { area: "pay" },
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPay,
};

const assertDebt: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { level: 1, name: "Debt and borrowing" })).toBeVisible();
  await expect(canvas.getByRole("heading", { name: "Try it with your own numbers" })).toBeVisible();
};

export const DebtLight: Story = {
  args: { area: "debt-and-borrowing" },
  globals: { theme: "light" },
  play: assertDebt,
};

export const DebtDark: Story = {
  args: { area: "debt-and-borrowing" },
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertDebt,
};

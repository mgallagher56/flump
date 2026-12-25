import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ALL_FIGURES, ENDS, FIGURES_ON, TAX_YEARS, WAITING_ACCESS } from "../../fixtures";
import { GiveViewAccessPage } from "./GiveViewAccessPage";

const IDLE = { pending: false, problem: null, error: null };
const meta: Meta<typeof GiveViewAccessPage> = {
  title: "6. Pages/View-only access/GiveViewAccessPage",
  tags: ["visual"],
  component: GiveViewAccessPage,
  args: {
    person: { name: "Alex", currency: "GBP" },
    taxYears: TAX_YEARS,
    ends: ENDS,
    draft: null,
    preview: { ...IDLE, shown: { figures: ALL_FIGURES, figuresOn: FIGURES_ON } },
    onPreview: fn(),
    give: { ...IDLE, given: null },
    onGive: fn(),
    onSignInAgain: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof GiveViewAccessPage>;

export const Form: Story = {};
export const FormDark: Story = { globals: { theme: "dark" } };
export const Preview: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Your budget" }));
    await userEvent.click(canvas.getByRole("button", { name: "See what they will see" }));
  },
};
export const LinkShown: Story = {
  args: {
    give: {
      ...IDLE,
      given: { access: WAITING_ACCESS, link: "https://app.example/view/join/a-link" },
    },
  },
};
export const CheckTheAddress: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "An accountant" }));
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Their email address" }),
      "sam@example.com",
    );
    await userEvent.click(canvas.getByRole("checkbox", { name: "Your budget" }));
    await userEvent.click(canvas.getByRole("button", { name: "Make the link" }));
  },
};

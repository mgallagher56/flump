import { RECENT_LOGIN } from "@flump/copy/conflict";
import { Button } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AddReviewForm, CHECKED_BY_ERROR } from "./AddReviewForm";

const meta: Meta<typeof AddReviewForm> = {
  title: "3. Patterns/Rollout/AddReviewForm",
  component: AddReviewForm,
  parameters: { layout: "padded" },
  args: {
    idPrefix: "budget-review",
    featureName: "Budget",
    today: "2026-12-16",
    onSubmit: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof AddReviewForm>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Record step" }));
    await expect(canvas.getByText(CHECKED_BY_ERROR)).toBeInTheDocument();
    await userEvent.type(canvas.getByLabelText(/^Checked by/), "Marc");
    await userEvent.click(canvas.getByRole("button", { name: "Record step" }));
    await expect(args.onSubmit).toHaveBeenCalled();
  },
};

export const Saving: Story = { args: { pending: true } };

export const Failed: Story = {
  args: { error: "We could not save that. Check the details and try again." },
};

export const SignInAgain: Story = {
  args: {
    error: RECENT_LOGIN,
    errorAction: (
      <Button size="sm" type="button" variant="outline">
        Sign in again
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: "Sign in again" }),
    ).toBeVisible();
  },
};

export const SignInAgainDark: Story = { ...SignInAgain, globals: { theme: "dark" } };

export const Dark: Story = { globals: { theme: "dark" } };

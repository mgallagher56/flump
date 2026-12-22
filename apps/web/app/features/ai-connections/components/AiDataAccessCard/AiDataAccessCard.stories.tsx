import { AI_DATA_SETS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AiDataAccessCard } from "./AiDataAccessCard";

const NOTHING_SHARED = {
  dataSets: [],
  showPersonalDetails: false,
  version: 0,
  updatedAt: null,
};

const meta: Meta<typeof AiDataAccessCard> = {
  title: "3. Patterns/AI connections/AiDataAccessCard",
  component: AiDataAccessCard,
  parameters: { layout: "padded" },
  args: {
    access: NOTHING_SHARED,
    status: "ready",
    offeredSets: AI_DATA_SETS,
    onSave: fn(async () => undefined),
    onReload: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof AiDataAccessCard>;

/** Everything off until the person turns it on; Save sends the whole choice. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const save = canvas.getByTestId("ai-data-access-save");
    await expect(save).toBeDisabled();
    await userEvent.click(canvas.getByRole("switch", { name: /^Budget/ }));
    await userEvent.click(save);
    await expect(args.onSave).toHaveBeenCalledWith({
      dataSets: ["budget"],
      showPersonalDetails: false,
    });
  },
};

export const DefaultDark: Story = { globals: { theme: "dark" } };

/** Showing names and details asks first, saying what is shared and what never is. */
export const ConfirmNamesAndDetails: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("switch", { name: /^Show names and details/ }));
    await expect(
      await page.findByText(
        "This never shares client email or postal addresses, your notes or your receipts.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Keep them hidden" }));
    // The dialog hides the page from assistive tech until its exit finishes.
    await waitFor(() => expect(page.queryByRole("alertdialog")).toBeNull());
    await expect(
      canvas.getByRole<HTMLInputElement>("switch", { name: /^Show names and details/ }).checked,
    ).toBe(false);
  },
};

export const SomeShared: Story = {
  args: {
    access: {
      dataSets: ["accounts", "budget", "workLog"],
      showPersonalDetails: true,
      version: 3,
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
  },
};

export const SomeSharedDark: Story = { ...SomeShared, globals: { theme: "dark" } };

/** A save refused because the choices changed elsewhere: the card says so and offers Reload. */
export const ChangedElsewhere: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("These settings changed somewhere else. Reload to see them.");
    }),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", { name: /^Accounts and net worth/ }));
    await userEvent.click(canvas.getByTestId("ai-data-access-save"));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "These settings changed somewhere else. Reload to see them.",
    );
    await userEvent.click(canvas.getByTestId("ai-data-access-reload"));
    await expect(args.onReload).toHaveBeenCalled();
  },
};

export const Loading: Story = { args: { access: null, status: "loading" } };

export const LoadFailed: Story = { args: { access: null, status: "failed" } };

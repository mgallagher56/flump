import { AI_DATA_SETS } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { Button } from "@repo/ui";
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
    signInAgain: {
      message: RECENT_LOGIN,
      action: <Button type="button">Sign in again</Button>,
    },
  },
};

export default meta;
type Story = StoryObj<typeof AiDataAccessCard>;

const openDetail = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "Choose what AI can use" }),
  );
  return within(await within(canvasElement.ownerDocument.body).findByRole("dialog"));
};

/** Off until the person turns it on: the one switch shares every set, names hidden. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", { name: /^Let AI use my Flump data/ }));
    await expect(args.onSave).toHaveBeenCalledWith({
      dataSets: AI_DATA_SETS,
      showPersonalDetails: false,
    });
  },
};

/** The detail, for anyone who wants it: each switch saves the whole choice. */
export const Detail: Story = {
  play: async ({ canvasElement, args }) => {
    const dialog = await openDetail(canvasElement);
    await userEvent.click(dialog.getByRole("switch", { name: /^Budget/ }));
    await expect(args.onSave).toHaveBeenCalledWith({
      dataSets: ["budget"],
      showPersonalDetails: false,
    });
  },
};

export const DetailDark: Story = { ...Detail, globals: { theme: "dark" } };

/** At phone width the detail scrolls inside its sheet, with Done in view. */
export const DetailMobile: Story = {
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const dialog = await openDetail(canvasElement);
    // The sheet fades in.
    await waitFor(() => expect(dialog.getByRole("button", { name: "Done" })).toBeVisible());
  },
};

export const DefaultDark: Story = { globals: { theme: "dark" } };

/** Showing names and details asks first, saying what is shared and what never is. */
export const ConfirmNamesAndDetails: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await openDetail(canvasElement);
    await userEvent.click(dialog.getByRole("switch", { name: /^Show names and details/ }));
    await expect(
      await page.findByText(
        "This never shares client email or postal addresses, your notes or your receipts.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Keep them hidden" }));
    // The dialog hides the page from assistive tech until its exit finishes.
    await waitFor(() => expect(page.queryByRole("alertdialog")).toBeNull());
    await expect(
      dialog.getByRole<HTMLInputElement>("switch", { name: /^Show names and details/ }).checked,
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
    await userEvent.click(canvas.getByRole("switch", { name: /^Let AI use my Flump data/ }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "These settings changed somewhere else. Reload to see them.",
    );
    await userEvent.click(canvas.getByTestId("ai-data-access-reload"));
    await expect(args.onReload).toHaveBeenCalled();
  },
};

/** Any other failed save: the switch goes back and a line says so. */
export const SaveFailed: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("Request failed");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const all = canvas.getByRole<HTMLInputElement>("switch", { name: /^Let AI use my Flump data/ });
    await userEvent.click(all);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Your choices could not be saved. Try again in a moment.",
    );
    await expect(all.checked).toBe(false);
  },
};

export const Loading: Story = { args: { access: null, status: "loading" } };

export const LoadFailed: Story = { args: { access: null, status: "failed" } };

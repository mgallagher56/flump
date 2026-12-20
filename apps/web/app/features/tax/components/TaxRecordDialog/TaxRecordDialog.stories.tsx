import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AppBottomBar } from "~/components/navigation/AppBottomBar/AppBottomBar";
import { TaxRecordDialog } from "./TaxRecordDialog";
import type { TaxRecordDraft } from "./TaxRecordDialog";

const draft: TaxRecordDraft = {
  name: "",
  source: "self-employed",
  type: "expense",
  category: "office_costs",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
  receiptFilename: null,
  receiptMimeType: null,
  receiptFile: null,
  receiptCleared: false,
};

const meta: Meta<typeof TaxRecordDialog> = {
  title: "3. Patterns/Tax/TaxRecordDialog",
  component: TaxRecordDialog,
  parameters: {
    layout: "fullscreen",
    router: {
      location: {
        pathname: "/app/tax",
        search: "",
        hash: "",
        state: null,
        key: "tax",
      },
    },
  },
  args: {
    open: true,
    mode: "add",
    initial: draft,
    onOpenChange: fn(),
    onSave: fn(),
  },
  // The app's bottom bar sits under the dialog, as on a phone, so any overlap shows up here.
  render: (args) => (
    <>
      <AppBottomBar user={{ id: "1" }} />
      <TaxRecordDialog {...args} />
    </>
  ),
  globals: { viewport: { value: "mobile1" } },
};
export default meta;
type Story = StoryObj<typeof TaxRecordDialog>;

const play: Story["play"] = async () => {
  const dialog = within(document.body).getByRole("dialog");
  const scope = within(dialog);
  // Amount is the second field, straight after the name (R2-8).
  const fields = [...dialog.querySelectorAll("input, select")];
  await expect(fields[1]).toBe(scope.getByLabelText(/^Amount/));
  // The actions stay in view and nothing (the bottom bar included) draws over them.
  const save = scope.getByRole("button", { name: "Add record" });
  const box = save.getBoundingClientRect();
  await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  await expect(save.contains(top)).toBe(true);
  // Category and notes wait under a toggle named for them.
  await userEvent.click(scope.getByRole("button", { name: "Category and notes" }));
  // The drawer body fades in, so wait for it.
  await waitFor(() => expect(scope.getByLabelText("Category")).toBeVisible());
};

export const AddOnPhone: Story = { globals: { theme: "light" }, play };

export const AddOnPhoneDark: Story = { globals: { theme: "dark" }, play };

/** A rental record linked to the property it is for (slice 7). */
const linkedPlay: Story["play"] = async ({ args }) => {
  const scope = within(within(document.body).getByRole("dialog"));
  const select = scope.getByLabelText("Linked account") as HTMLSelectElement;
  await userEvent.selectOptions(select, "p1");
  await expect(select.value).toBe("p1");
  await userEvent.type(scope.getByLabelText(/^Name/), "Flat rent");
  await userEvent.type(scope.getByLabelText(/^Amount/), "1150");
  await userEvent.click(scope.getByRole("button", { name: "Add record" }));
  await expect(args.onSave).toHaveBeenCalledWith(expect.objectContaining({ accountId: "p1" }));
};

const linkedArgs = {
  initial: {
    ...draft,
    source: "rental" as const,
    type: "income" as const,
    category: "rental_income",
  },
  accounts: [
    { id: "p1", name: "Flat 2", type: "Property", accountSubtype: "rental" },
    {
      id: "m1",
      name: "Flat 2 mortgage",
      type: "Mortgage",
      accountSubtype: "btl_mortgage",
    },
  ],
};

export const LinkedAccount: Story = {
  args: linkedArgs,
  globals: { theme: "light" },
  play: linkedPlay,
};

export const LinkedAccountDark: Story = {
  args: linkedArgs,
  globals: { theme: "dark" },
  play: linkedPlay,
};

/**
 * "Choose from Google Drive" beside the device controls, shown when the driveReceipts flag is on
 * and the Drive config is set. Sample config only: the story never opens Google.
 */
const driveArgs = {
  driveReceipts: { clientId: "sample-client", apiKey: "sample-key", projectNumber: "1" },
};

const drivePlay: Story["play"] = async () => {
  const scope = within(within(document.body).getByRole("dialog"));
  await expect(scope.getByRole("button", { name: "Choose from Google Drive" })).toBeVisible();
  await expect(scope.getByLabelText("Upload a file")).toBeTruthy();
};

export const ChooseFromDrive: Story = {
  args: driveArgs,
  globals: { theme: "light" },
  play: drivePlay,
};

export const ChooseFromDriveDark: Story = {
  args: driveArgs,
  globals: { theme: "dark" },
  play: drivePlay,
};

import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AppBottomBar } from "~/components/navigation/AppBottomBar/AppBottomBar";
import { DRIVE_POPUP_CLOSED_ERROR } from "../../googleDrivePicker";
import type { GooglePickerData, GoogleNamespace } from "../../googleDrivePicker";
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
  const save = scope.getByRole("button", { name: /^Add (income|expense)$/ });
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
  await userEvent.click(scope.getByRole("button", { name: /^Add (income|expense)$/ }));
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
  // The dialog fades in, so wait for it to be shown, as the stories above do.
  await waitFor(() =>
    expect(scope.getByRole("button", { name: "Choose from Google Drive" })).toBeVisible(),
  );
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

/** A Drive file id of the shape Google gives, built at run time. */
const SAMPLE_DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-"].join("");

/**
 * Stands in for Google's scripts so a story never reaches Google: the sign-in window either
 * closes before access is given, or gives a token and the Picker picks a PDF at once, whose copy
 * never finishes. Returns the clean-up Storybook runs after the story.
 */
const fakeGoogle = (outcome: "copying" | "closed") => () => {
  const realFetch = window.fetch;
  const google: GoogleNamespace = {
    accounts: {
      oauth2: {
        initTokenClient: (config) => ({
          requestAccessToken: () => {
            if (outcome === "closed") {
              config.error_callback?.({ type: "popup_closed" });
            } else {
              config.callback({ access_token: "sample" });
            }
          },
        }),
        hasGrantedAllScopes: () => true,
      },
    },
    picker: {
      ViewId: { DOCS: "all" },
      Action: { PICKED: "picked", CANCEL: "cancel" },
      DocsView: class {
        setMimeTypes() {
          return this;
        }
      },
      PickerBuilder: class {
        callback: (data: GooglePickerData) => void = () => undefined;
        addView() {
          return this;
        }
        setOAuthToken() {
          return this;
        }
        setDeveloperKey() {
          return this;
        }
        setAppId() {
          return this;
        }
        setCallback(cb: (data: GooglePickerData) => void) {
          this.callback = cb;
          return this;
        }
        build() {
          const cb = this.callback;
          const doc = { id: SAMPLE_DRIVE_ID, name: "boiler.pdf", mimeType: "application/pdf" };
          return { setVisible: () => cb({ action: "picked", docs: [doc] }) };
        }
      },
    },
  };
  window.google = google;
  window.gapi = { load: () => undefined };
  // The copy from Drive waits for ever, so the story holds on "Getting the file ready".
  window.fetch = (input, init) =>
    String(input).startsWith("https://www.googleapis.com/")
      ? new Promise<Response>(() => {
          // Never settles.
        })
      : realFetch(input, init);
  return () => {
    delete window.google;
    delete window.gapi;
    window.fetch = realFetch;
  };
};

/** A file chosen in Drive is being copied in: the receipt controls wait and say so. */
const driveBusyPlay: Story["play"] = async () => {
  const scope = within(within(document.body).getByRole("dialog"));
  await userEvent.click(scope.getByRole("button", { name: "Choose from Google Drive" }));
  const back = within(await within(document.body).findByRole("dialog"));
  // The form comes back with the dialog's own fade, so its first frame is not visible yet.
  const waiting = await back.findByText("Getting the file ready.");
  await waitFor(() => expect(waiting).toBeVisible());
  await expect(back.getByRole("button", { name: "Choose from Google Drive" })).toBeDisabled();
  await expect(back.getByLabelText("Upload a file")).toBeDisabled();
};

export const ChooseFromDriveBusy: Story = {
  args: driveArgs,
  beforeEach: fakeGoogle("copying"),
  globals: { theme: "light" },
  play: driveBusyPlay,
};

export const ChooseFromDriveBusyDark: Story = {
  args: driveArgs,
  beforeEach: fakeGoogle("copying"),
  globals: { theme: "dark" },
  play: driveBusyPlay,
};

/** Google's window closed before access was given: the receipt's error says why. */
const driveErrorPlay: Story["play"] = async () => {
  const scope = within(within(document.body).getByRole("dialog"));
  const button = scope.getByRole("button", { name: "Choose from Google Drive" });
  await userEvent.click(button);
  await expect((await scope.findByRole("alert")).textContent).toBe(DRIVE_POPUP_CLOSED_ERROR);
  await waitFor(() => expect(button).toHaveFocus());
};

export const ChooseFromDriveError: Story = {
  args: driveArgs,
  beforeEach: fakeGoogle("closed"),
  globals: { theme: "light" },
  play: driveErrorPlay,
};

export const ChooseFromDriveErrorDark: Story = {
  args: driveArgs,
  beforeEach: fakeGoogle("closed"),
  globals: { theme: "dark" },
  play: driveErrorPlay,
};

/**
 * "Fill in from receipt" on a new expense, shown when the receiptReading flag is on: the
 * receipt comes first, and the form is filled in for the person to check. Made-up answer only.
 */
const readingArgs: Story["args"] = {
  receiptReading: {
    status: async () => ({ enabled: true, optedIn: true }),
    setConsent: async (optedIn) => ({ enabled: true, optedIn }),
    read: async () => ({
      status: "read",
      reading: {
        merchant: "Bell Hardware",
        date: "2026-07-14",
        amount: 29.74,
        currency: "GBP",
        category: "office_costs",
      },
    }),
  },
};

const readingPlay: Story["play"] = async () => {
  const scope = within(within(document.body).getByRole("dialog"));
  const canvas = document.createElement("canvas");
  const photo = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg");
  });
  const till = new File(photo ? [photo] : [], "till.jpg", { type: "image/jpeg" });
  await userEvent.upload(scope.getByLabelText("Upload a file"), till);
  await userEvent.click(await scope.findByRole("button", { name: "Fill in from receipt" }));
  await expect(
    await scope.findByText(
      "Filled in the name, amount, date and category. Check them before you save.",
    ),
  ).toBeVisible();
  await expect(scope.getByLabelText(/^Name/)).toHaveValue("Bell Hardware");
};

export const FilledInFromReceipt: Story = {
  args: readingArgs,
  globals: { theme: "light" },
  play: readingPlay,
};

export const FilledInFromReceiptDark: Story = {
  args: readingArgs,
  globals: { theme: "dark" },
  play: readingPlay,
};

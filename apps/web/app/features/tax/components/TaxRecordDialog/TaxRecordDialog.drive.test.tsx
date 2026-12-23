import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RECEIPT_PDF_SIZE_ERROR } from "~/containers/tax/receipt-file";
import type { DrivePick, DrivePickSteps } from "../../googleDrivePicker";
import { DRIVE_DOWNLOAD_ERROR, DRIVE_POPUP_CLOSED_ERROR } from "../../googleDrivePicker";
import { TaxRecordDialog } from "./TaxRecordDialog";
import type { TaxRecordDraft } from "./TaxRecordDialog";

// Google's side (scripts, token, Picker, download) is the boundary: each test says how it ends.
const drive = vi.hoisted(() => ({
  choose: null as null | ((steps: DrivePickSteps) => Promise<DrivePick>),
  calls: 0,
}));
vi.mock("../../googleDrivePicker", async () => {
  const actual =
    await vi.importActual<typeof import("../../googleDrivePicker")>("../../googleDrivePicker");
  return {
    ...actual,
    chooseDriveReceipt: (_config: unknown, steps: DrivePickSteps = {}) => {
      drive.calls += 1;
      return drive.choose ? drive.choose(steps) : Promise.resolve({ kind: "cancelled" });
    },
  };
});

const CONFIG = { clientId: "client-id", apiKey: "api-key", projectNumber: "123456789012" };
/** A Drive file id of the shape Google gives, built at run time. */
const DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-"].join("");

const pdf = (name: string, size = 16) =>
  new File([new Uint8Array(size)], name, { type: "application/pdf" });

const draft: TaxRecordDraft = {
  name: "Boiler",
  source: "rental",
  type: "expense",
  category: "repairs_maintenance",
  amount: 380,
  date: "2026-07-14",
  frequency: "one-off",
  endDate: "",
  notes: "",
  receiptFilename: null,
  receiptMimeType: null,
  receiptFile: null,
  receiptCleared: false,
  receiptDriveFileId: null,
};

const setup = (driveReceipts: typeof CONFIG | null = CONFIG) => {
  const onSave = vi.fn<(saved: TaxRecordDraft) => void>();
  render(
    <TaxRecordDialog
      open
      mode="add"
      initial={draft}
      onOpenChange={vi.fn()}
      onSave={onSave}
      driveReceipts={driveReceipts}
    />,
  );
  return { onSave, dialog: () => screen.getByRole("dialog", { name: /^Add (income|expense)$/ }) };
};

const DRIVE_BUTTON = { name: "Choose from Google Drive" };

/** A Drive pick a test ends when it chooses. */
interface HeldPick {
  finish?: (pick: DrivePick) => void;
}

beforeEach(() => {
  drive.choose = null;
  drive.calls = 0;
});

describe("TaxRecordDialog, a receipt from Google Drive", () => {
  it("offers no Drive control without the Drive config", () => {
    const { dialog } = setup(null);
    expect(within(dialog()).queryByRole("button", DRIVE_BUTTON)).toBeNull();
    // The device controls are still there.
    expect(within(dialog()).getByLabelText("Upload a file")).toBeTruthy();
  });

  it("fills the draft with the copied file and its Drive file id", async () => {
    drive.choose = async () => ({
      kind: "picked",
      file: pdf("boiler.pdf"),
      driveFileId: DRIVE_ID,
    });
    const { dialog, onSave } = setup();
    await userEvent.click(within(dialog()).getByRole("button", DRIVE_BUTTON));
    expect(await within(dialog()).findByText("boiler.pdf")).toBeTruthy();
    await userEvent.click(within(dialog()).getByRole("button", { name: /^Add (income|expense)$/ }));
    const saved = onSave.mock.calls[0]?.[0];
    expect(saved?.receiptFile?.name).toBe("boiler.pdf");
    expect(saved?.receiptMimeType).toBe("application/pdf");
    expect(saved?.receiptDriveFileId).toBe(DRIVE_ID);
    expect(drive.calls).toBe(1);
  });

  it("clears the Drive file id when a file from the device replaces it", async () => {
    drive.choose = async () => ({ kind: "picked", file: pdf("boiler.pdf"), driveFileId: DRIVE_ID });
    const { dialog, onSave } = setup();
    await userEvent.click(within(dialog()).getByRole("button", DRIVE_BUTTON));
    await within(dialog()).findByText("boiler.pdf");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove receipt" }));
    await userEvent.upload(within(dialog()).getByLabelText("Upload a file"), pdf("scan.pdf"));
    await within(dialog()).findByText("scan.pdf");
    await userEvent.click(within(dialog()).getByRole("button", { name: /^Add (income|expense)$/ }));
    const saved = onSave.mock.calls[0]?.[0];
    expect(saved?.receiptFile?.name).toBe("scan.pdf");
    expect(saved?.receiptDriveFileId).toBeNull();
  });

  it("a device pick sets no Drive file id, whatever the draft held before", async () => {
    const onSave = vi.fn<(saved: TaxRecordDraft) => void>();
    render(
      <TaxRecordDialog
        open
        mode="add"
        initial={{ ...draft, receiptDriveFileId: DRIVE_ID }}
        onOpenChange={vi.fn()}
        onSave={onSave}
        driveReceipts={CONFIG}
      />,
    );
    const dialog = screen.getByRole("dialog");
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf("scan.pdf"));
    await within(dialog).findByText("scan.pdf");
    await userEvent.click(within(dialog).getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave.mock.calls[0]?.[0].receiptDriveFileId).toBeNull();
  });

  it("shows why in the receipt's error and keeps no file when Drive fails", async () => {
    drive.choose = async () => ({ kind: "failed", error: DRIVE_POPUP_CLOSED_ERROR });
    const { dialog } = setup();
    await userEvent.click(within(dialog()).getByRole("button", DRIVE_BUTTON));
    expect((await within(dialog()).findByRole("alert")).textContent).toBe(DRIVE_POPUP_CLOSED_ERROR);
    expect(within(dialog()).queryByRole("button", { name: "Remove receipt" })).toBeNull();
  });

  it("puts a Drive file through the same size check as a device file", async () => {
    // 4 MB and one byte: just over the PDF limit (4 x 1024 x 1024 + 1).
    drive.choose = async () => ({
      kind: "picked",
      file: pdf("big.pdf", 4 * 1024 * 1024 + 1),
      driveFileId: DRIVE_ID,
    });
    const { dialog, onSave } = setup();
    await userEvent.click(within(dialog()).getByRole("button", DRIVE_BUTTON));
    expect((await within(dialog()).findByRole("alert")).textContent).toBe(RECEIPT_PDF_SIZE_ERROR);
    await userEvent.click(within(dialog()).getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave.mock.calls[0]?.[0].receiptFile).toBeNull();
    expect(onSave.mock.calls[0]?.[0].receiptDriveFileId).toBeNull();
  });

  it("says nothing when the Picker is cancelled", async () => {
    drive.choose = async () => ({ kind: "cancelled" });
    const { dialog } = setup();
    await userEvent.click(within(dialog()).getByRole("button", DRIVE_BUTTON));
    expect(drive.calls).toBe(1);
    expect(within(dialog()).queryByRole("alert")).toBeNull();
    expect(within(dialog()).getByRole("button", DRIVE_BUTTON)).toBeTruthy();
  });

  it("steps aside while the Picker is open and comes back with the draft as it was", async () => {
    const held: HeldPick = {};
    let pickerSteps: DrivePickSteps = {};
    drive.choose = (steps) => {
      pickerSteps = steps;
      return new Promise((resolve) => {
        held.finish = resolve;
      });
    };
    setup();
    const nameField = within(screen.getByRole("dialog")).getByLabelText(/^Name/);
    await userEvent.clear(nameField);
    await userEvent.type(nameField, "New boiler");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", DRIVE_BUTTON));
    // While Google's windows are up, a second press and the device inputs wait.
    expect(within(screen.getByRole("dialog")).getByRole("button", DRIVE_BUTTON)).toHaveProperty(
      "disabled",
      true,
    );
    expect(within(screen.getByRole("dialog")).getByLabelText("Upload a file")).toHaveProperty(
      "disabled",
      true,
    );
    act(() => pickerSteps.onPickerOpen?.());
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => pickerSteps.onPickerClose?.());
    await act(async () =>
      held.finish?.({ kind: "picked", file: pdf("boiler.pdf"), driveFileId: DRIVE_ID }),
    );
    const back = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    expect(await within(back).findByText("boiler.pdf")).toBeTruthy();
    expect(within(back).getByLabelText<HTMLInputElement>(/^Name/).value).toBe("New boiler");
  });
});

/** The page's own button that opens the dialog, as the Self Assessment page has. */
const Host = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Add a record
      </button>
      <TaxRecordDialog
        open={open}
        mode="add"
        initial={draft}
        onOpenChange={setOpen}
        onSave={vi.fn()}
        driveReceipts={CONFIG}
      />
    </>
  );
};

/**
 * Opens the dialog from the page's button, presses "Choose from Google Drive" and shows the
 * Picker (the dialog steps aside), leaving the test to end the pick.
 */
const openPicker = async () => {
  const held: HeldPick = {};
  let pickerSteps: DrivePickSteps = {};
  drive.choose = (steps) => {
    pickerSteps = steps;
    return new Promise((resolve) => {
      held.finish = resolve;
    });
  };
  render(<Host />);
  await userEvent.click(screen.getByRole("button", { name: "Add a record" }));
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", DRIVE_BUTTON));
  act(() => pickerSteps.onPickerOpen?.());
  expect(screen.queryByRole("dialog")).toBeNull();
  return {
    end: async (pick: DrivePick, copying = false) => {
      if (copying) {
        act(() => pickerSteps.onCopying?.());
      }
      await act(async () => held.finish?.(pick));
      return screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    },
  };
};

describe("TaxRecordDialog, focus after a Google Drive pick", () => {
  it("returns focus to the Drive button after the Picker is cancelled", async () => {
    const { end } = await openPicker();
    const back = await end({ kind: "cancelled" });
    expect(document.activeElement).toBe(within(back).getByRole("button", DRIVE_BUTTON));
  });

  it("returns focus to the Drive button, which reads out the error, after a failed copy", async () => {
    const { end } = await openPicker();
    const back = await end({ kind: "failed", error: DRIVE_DOWNLOAD_ERROR }, true);
    const button = within(back).getByRole("button", DRIVE_BUTTON);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-describedby")).toBe("tax-receipt-label tax-receipt-error");
    expect(within(back).getByRole("alert").textContent).toBe(DRIVE_DOWNLOAD_ERROR);
  });

  it("moves focus to Remove receipt after a file is copied in", async () => {
    const { end } = await openPicker();
    const back = await end(
      { kind: "picked", file: pdf("boiler.pdf"), driveFileId: DRIVE_ID },
      true,
    );
    const remove = await within(back).findByRole("button", { name: "Remove receipt" });
    expect(document.activeElement).toBe(remove);
  });

  it("still returns focus to the page's button on close, after the Picker's hide and show", async () => {
    const { end } = await openPicker();
    const back = await end({ kind: "cancelled" });
    await userEvent.click(within(back).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add a record" }));
  });
});

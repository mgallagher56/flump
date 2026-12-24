import type { TaxRecord } from "@flump/finance-engine";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import type { DrivePick } from "../googleDrivePicker";
import { useTaxRecordEditor } from "./useTaxRecordEditor";

// Google's side of "Choose from Google Drive" is the boundary: a test sets how a pick ends.
const drivePick = vi.hoisted(() => ({ result: { kind: "cancelled" } as DrivePick }));
vi.mock("../googleDrivePicker", async () => ({
  ...(await vi.importActual<typeof import("../googleDrivePicker")>("../googleDrivePicker")),
  chooseDriveReceipt: () => Promise.resolve(drivePick.result),
}));

// A fetcher the test drives: submit records the form, `land` finishes the save.
const fetcherState = vi.hoisted(() => ({
  state: "idle" as "idle" | "submitting" | "loading",
  data: undefined as unknown,
  submit: vi.fn(),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useFetcher: () => ({
      state: fetcherState.state,
      data: fetcherState.data,
      submit: (...args: Array<unknown>) => {
        fetcherState.submit(...args);
        fetcherState.state = "submitting";
      },
    }),
  };
});

const Page: FC = () => {
  const editor = useTaxRecordEditor({ records: [], taxYear: "2026/27" });
  return (
    <>
      <button onClick={() => editor.openAdd("self-employed", "income")} type="button">
        Open
      </button>
      {editor.receiptNotice ? <p role="alert">{editor.receiptNotice}</p> : null}
      {editor.receiptPlusPrompt ? <p data-testid="receipt-plus" id="receipt-plus" /> : null}
      {editor.dialogs}
    </>
  );
};

describe("useTaxRecordEditor: add and start another (E38 S2)", () => {
  beforeEach(() => {
    fetcherState.state = "idle";
    fetcherState.data = undefined;
    fetcherState.submit.mockClear();
  });

  it("keeps the dialog open on a blank record with the same source after the save lands", async () => {
    const { rerender } = render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add and start another" }));
    expect(fetcherState.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "create-transaction",
        name: "Design work",
        amount: "800",
        source: "self-employed",
      }),
      { method: "POST" },
    );

    // The save lands.
    fetcherState.state = "idle";
    fetcherState.data = { success: true };
    rerender(<Page />);

    const still = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    // Two live regions: this message and the receipt's (empty) "getting the file ready" one.
    expect(
      within(still)
        .getAllByRole("status")
        .map((s) => s.textContent),
    ).toEqual(["Design work added. Add the next record.", ""]);
    expect((within(still).getByLabelText(/^Name/) as HTMLInputElement).value).toBe("");
    expect((within(still).getByLabelText("Income source") as HTMLSelectElement).value).toBe(
      "self-employed",
    );
  });

  it("sends a chosen receipt as a file part of a multipart form", async () => {
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
    const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
    await within(dialog).findByText("invoice.pdf");
    await userEvent.click(within(dialog).getByRole("button", { name: /^Add (income|expense)$/ }));

    const [sent, options] = fetcherState.submit.mock.calls[0] ?? [];
    expect(options).toEqual({ method: "POST", encType: "multipart/form-data" });
    if (!(sent instanceof FormData)) {
      throw new Error("expected the form to be sent as FormData");
    }
    expect(sent.get("intent")).toBe("create-transaction");
    expect(sent.get("name")).toBe("Design work");
    const file = sent.get("receiptFile");
    if (!(file instanceof File)) {
      throw new Error("expected a receiptFile part");
    }
    expect([file.name, file.type, file.size]).toEqual(["invoice.pdf", "application/pdf", 8]);
    // The name and type go with the file part only, never as fields of their own.
    expect(sent.has("receiptFilename")).toBe(false);
  });

  it.each([/^Add (income|expense)$/, "Add and start another"])(
    "after %s, a record that saved without its receipt closes the dialog and says why on the page",
    async (button) => {
      const { rerender } = render(<Page />);
      await userEvent.click(screen.getByRole("button", { name: "Open" }));
      const dialog = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
      await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
      await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
      const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
      await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
      await within(dialog).findByText("invoice.pdf");
      await userEvent.click(within(dialog).getByRole("button", { name: button }));
      expect(fetcherState.submit).toHaveBeenCalledTimes(1);

      const receiptError =
        "We saved the record but not the receipt. Edit the record to add the receipt again.";
      fetcherState.state = "idle";
      fetcherState.data = { success: true, savedId: "rec-1", receiptError };
      rerender(<Page />);

      // Closed, so saving again cannot add the record a second time.
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByRole("alert").textContent).toBe(receiptError);
    },
  );

  it("a record that saved over the free plan's receipts closes the dialog and flags the Plus note, not an error", async () => {
    const { rerender } = render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
    const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
    await within(dialog).findByText("invoice.pdf");
    expect(screen.queryByTestId("receipt-plus")).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: /^Add (income|expense)$/ }));

    fetcherState.state = "idle";
    fetcherState.data = { success: true, savedId: "rec-1", plusPrompt: "receipts" };
    rerender(<Page />);

    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByTestId("receipt-plus")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("closes the dialog after Add record, as before", async () => {
    const { rerender } = render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800{Enter}");
    expect(fetcherState.submit).toHaveBeenCalledTimes(1);
    fetcherState.state = "idle";
    fetcherState.data = { success: true };
    rerender(<Page />);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

const DRIVE_CONFIG = { clientId: "client-id", apiKey: "api-key", projectNumber: "123456789012" };
/** A Drive file id of the shape Google gives, built at run time. */
const DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-"].join("");

const DrivePage: FC<{ config: typeof DRIVE_CONFIG | null }> = ({ config }) => {
  const editor = useTaxRecordEditor({ records: [], taxYear: "2026/27", driveReceipts: config });
  return (
    <>
      <button onClick={() => editor.openAdd("self-employed", "expense")} type="button">
        Open
      </button>
      {editor.dialogs}
    </>
  );
};

const openWith = async (features: RolloutFeatures, config: typeof DRIVE_CONFIG | null) => {
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <DrivePage config={config} />
    </RolloutFeaturesContext.Provider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Open" }));
  return await screen.findByRole("dialog", { name: /^Add (income|expense)$/ });
};

const DRIVE_BUTTON = { name: "Choose from Google Drive" };

describe("useTaxRecordEditor: receipts from Google Drive", () => {
  beforeEach(() => {
    fetcherState.state = "idle";
    fetcherState.data = undefined;
    fetcherState.submit.mockClear();
    drivePick.result = { kind: "cancelled" };
  });

  it("offers Choose from Google Drive when the flag is on and the config is set", async () => {
    const dialog = await openWith(["selfAssessment", "driveReceipts"], DRIVE_CONFIG);
    expect(within(dialog).getByRole("button", DRIVE_BUTTON)).toBeTruthy();
  });

  it.each([
    ["the flag is off", ["selfAssessment"] as RolloutFeatures, DRIVE_CONFIG],
    ["the flags could not be read", null, DRIVE_CONFIG],
    ["the config is not set", ["driveReceipts"] as RolloutFeatures, null],
  ])("leaves it out when %s", async (_case, features, config) => {
    const dialog = await openWith(features, config);
    expect(within(dialog).queryByRole("button", DRIVE_BUTTON)).toBeNull();
  });

  it("sends the Drive file id as a field beside the copied file", async () => {
    drivePick.result = {
      kind: "picked",
      file: new File(["%PDF-1.4"], "boiler.pdf", { type: "application/pdf" }),
      driveFileId: DRIVE_ID,
    };
    const dialog = await openWith(["driveReceipts"], DRIVE_CONFIG);
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Boiler");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "380");
    await userEvent.click(within(dialog).getByRole("button", DRIVE_BUTTON));
    await within(dialog).findByText("boiler.pdf");
    await userEvent.click(within(dialog).getByRole("button", { name: /^Add (income|expense)$/ }));
    const [sent] = fetcherState.submit.mock.calls[0] ?? [];
    if (!(sent instanceof FormData)) {
      throw new Error("expected the form to be sent as FormData");
    }
    expect(sent.get("receiptDriveFileId")).toBe(DRIVE_ID);
    expect(sent.get("receiptFile")).toBeInstanceOf(File);
  });

  it("sends no Drive file id with a file from the device", async () => {
    const dialog = await openWith(["driveReceipts"], DRIVE_CONFIG);
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Boiler");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "380");
    const pdf = new File(["%PDF-1.4"], "scan.pdf", { type: "application/pdf" });
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
    await within(dialog).findByText("scan.pdf");
    await userEvent.click(within(dialog).getByRole("button", { name: /^Add (income|expense)$/ }));
    const [sent] = fetcherState.submit.mock.calls[0] ?? [];
    if (!(sent instanceof FormData)) {
      throw new Error("expected the form to be sent as FormData");
    }
    expect(sent.has("receiptDriveFileId")).toBe(false);
  });
});

describe("useTaxRecordEditor: receipt reading", () => {
  it.each<[RolloutFeatures, boolean]>([
    [["selfAssessment", "receiptReading"], true],
    [["selfAssessment"], false],
    // Flags that could not be read count as off.
    [null, false],
  ])("with the flags %j, puts the receipt first: %s", async (features, first) => {
    const dialog = await openWith(features, null);
    const order = within(dialog)
      .getByLabelText("Upload a file")
      .compareDocumentPosition(within(dialog).getByLabelText(/^Name/));
    expect(order).toBe(first ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING);
  });
});

const savedPension: TaxRecord = {
  id: "pension-1",
  userId: "user-1",
  name: "SIPP",
  source: "savings",
  type: "expense",
  category: "personal_pension",
  amount: 200,
  frequency: "monthly",
  date: "2026-04-06",
  endDate: null,
  notes: "Paid on the 1st",
  receiptFilename: null,
  receiptMimeType: null,
  createdAt: "2026-04-06T00:00:00Z",
  updatedAt: "2026-04-06T00:00:00Z",
};

const PensionPage: FC = () => {
  const editor = useTaxRecordEditor({ records: [savedPension], taxYear: "2026/27" });
  return (
    <>
      <button onClick={editor.openAddPensionPayment} type="button">
        Open new
      </button>
      <button onClick={() => editor.openEdit(savedPension)} type="button">
        Open saved
      </button>
      {editor.dialogs}
    </>
  );
};

describe("useTaxRecordEditor: pension payments", () => {
  beforeEach(() => {
    fetcherState.state = "idle";
    fetcherState.data = undefined;
    fetcherState.submit.mockClear();
  });

  it("saves a new payment as a savings expense of what the person paid", async () => {
    render(<PensionPage />);
    await userEvent.click(screen.getByRole("button", { name: "Open new" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a pension payment" });
    await userEvent.type(within(dialog).getByLabelText(/^Amount you paid/), "8000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add payment" }));
    expect(fetcherState.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "create-transaction",
        source: "savings",
        type: "expense",
        category: "personal_pension",
        name: "Pension payment",
        amount: "8000",
      }),
      { method: "POST" },
    );
  });

  it("opens a saved payment in its own form and keeps its notes", async () => {
    render(<PensionPage />);
    await userEvent.click(screen.getByRole("button", { name: "Open saved" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit pension payment" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(fetcherState.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "update-transaction",
        id: "pension-1",
        category: "personal_pension",
        notes: "Paid on the 1st",
      }),
      { method: "POST" },
    );
  });
});

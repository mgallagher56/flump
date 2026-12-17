import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useTaxRecordEditor } from "./useTaxRecordEditor";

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
    const dialog = screen.getByRole("dialog", { name: "Add a record" });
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

    const still = await screen.findByRole("dialog", { name: "Add a record" });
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
    const dialog = screen.getByRole("dialog", { name: "Add a record" });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
    const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
    await within(dialog).findByText("invoice.pdf");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add record" }));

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

  it.each(["Add record", "Add and start another"])(
    "after %s, a record that saved without its receipt closes the dialog and says why on the page",
    async (button) => {
      const { rerender } = render(<Page />);
      await userEvent.click(screen.getByRole("button", { name: "Open" }));
      const dialog = screen.getByRole("dialog", { name: "Add a record" });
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
    const dialog = screen.getByRole("dialog", { name: "Add a record" });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800");
    const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
    await userEvent.upload(within(dialog).getByLabelText("Upload a file"), pdf);
    await within(dialog).findByText("invoice.pdf");
    expect(screen.queryByTestId("receipt-plus")).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Add record" }));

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
    const dialog = screen.getByRole("dialog", { name: "Add a record" });
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Design work");
    await userEvent.type(within(dialog).getByLabelText(/^Amount/), "800{Enter}");
    expect(fetcherState.submit).toHaveBeenCalledTimes(1);
    fetcherState.state = "idle";
    fetcherState.data = { success: true };
    rerender(<Page />);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

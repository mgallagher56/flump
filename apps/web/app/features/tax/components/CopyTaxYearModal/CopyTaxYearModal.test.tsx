import type { TaxRecord } from "@flump/finance-engine";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { jsonArray, stringField } from "~/test/parse-body";
import customRender from "~/testUtils/customRender";
import { CopyTaxYearModal } from "./CopyTaxYearModal";
import type { CopyTaxYearModalProps } from "./CopyTaxYearModal";

const mockSubmit = vi.fn();
vi.mock("react-router", async () => {
  const actual = await vi.importActual<any>("react-router");
  return {
    ...actual,
    useFetcher: () => ({
      submit: mockSubmit,
      state: "idle",
      data: null,
    }),
  };
});

const Harness = ({ modalProps }: { modalProps: CopyTaxYearModalProps }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open copy
      </button>
      <CopyTaxYearModal {...modalProps} open={open} onClose={() => setOpen(false)} />
    </>
  );
};

describe("<CopyTaxYearModal />", () => {
  const mockRecords: Array<TaxRecord> = [
    {
      id: "rec-1",
      userId: "user-1",
      name: "Property Flat A Rent",
      type: "income",
      source: "rental",
      amount: 1400,
      frequency: "monthly",
      date: "2024-04-06",
      endDate: null,
      category: "rental_income",
      notes: null,
      receiptFilename: null,
      receiptMimeType: null,
      receiptData: null,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    },
  ];

  const defaultProps: CopyTaxYearModalProps = {
    open: true,
    onClose: vi.fn(),
    records: mockRecords,
    availableYears: ["2023/24", "2024/25", "2025/26"],
    initialSourceYear: "2024/25",
    initialTargetYear: "2025/26",
  };

  test("renders modal and candidate records", () => {
    const { getByText, getByDisplayValue } = customRender(<CopyTaxYearModal {...defaultProps} />);

    expect(getByText("Copy records from another tax year")).toBeDefined();
    expect(getByText("Copy from")).toBeDefined();
    expect(getByText("Copy to")).toBeDefined();
    expect(getByDisplayValue("Property Flat A Rent")).toBeDefined();
    expect(getByText("Copy records")).toBeDefined();
  });

  test("filters to regular records with a switch, not a button whose words change", () => {
    // The filter was a button that read as a label (text-controls audit); it is an on/off setting.
    const oneOff: TaxRecord = {
      ...mockRecords[0],
      id: "rec-2",
      name: "Boiler repair",
      type: "expense",
      frequency: "one-off",
      category: "repairs_maintenance",
    };
    const { getByDisplayValue, queryByDisplayValue } = customRender(
      <CopyTaxYearModal {...defaultProps} records={[...mockRecords, oneOff]} />,
    );
    const filter = screen.getByRole<HTMLInputElement>("switch", { name: /Regular records only/ });
    expect(filter.getAttribute("aria-pressed")).toBeNull();
    // On by default: one-off records are left out until the person turns the filter off.
    expect(filter.checked).toBe(true);
    expect(queryByDisplayValue("Boiler repair")).toBeNull();
    fireEvent.click(filter);
    expect(filter.checked).toBe(false);
    expect(getByDisplayValue("Boiler repair")).toBeDefined();
    expect(getByDisplayValue("Property Flat A Rent")).toBeDefined();
  });

  test("allows applying percentage adjustment and submitting copy", () => {
    const { getByText } = customRender(<CopyTaxYearModal {...defaultProps} />);

    // Click +5% button
    const plus5Btn = getByText("+5%");
    fireEvent.click(plus5Btn);

    // Click Copy Records
    const copyBtn = getByText("Copy records");
    fireEvent.click(copyBtn);

    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "bulk-create-transactions",
      }),
      expect.objectContaining({
        method: "POST",
      }),
    );
  });

  test.each([
    ["2025/26", "2025-04-06", "2025-03-31"],
    // Two years on: the earlier record keeps counting in the year between.
    ["2026/27", "2026-04-06", "2026-03-31"],
  ])("copying a running record to %s leaves no month uncounted", (target, start, end) => {
    mockSubmit.mockClear();
    const records = [{ ...mockRecords[0], date: "2025-02-10" }];
    customRender(
      <CopyTaxYearModal {...defaultProps} records={records} initialTargetYear={target} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy records" }));
    const sent = mockSubmit.mock.calls[0][0];
    expect(JSON.parse(sent.records)[0]).toMatchObject({ date: start, endDate: null });
    expect(JSON.parse(sent.capPreviousRecordIds)).toEqual([{ id: "rec-1", endDate: end }]);
  });

  test("copying into an earlier year ends the copy there and leaves the original alone", () => {
    mockSubmit.mockClear();
    const records = [
      { ...mockRecords[0], date: "2025-06-10" },
      { ...mockRecords[0], id: "rec-2", name: "Already counted", date: "2023-06-10" },
    ];
    customRender(
      <CopyTaxYearModal
        {...defaultProps}
        records={records}
        initialSourceYear="2025/26"
        initialTargetYear="2024/25"
      />,
    );
    expect(screen.queryByDisplayValue("Already counted")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /^End the earlier records/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copy records" }));
    const sent = mockSubmit.mock.calls[0][0];
    const copies = JSON.parse(sent.records);
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatchObject({ date: "2024-06-10", endDate: "2025-03-31" });
    expect(JSON.parse(sent.capPreviousRecordIds)).toEqual([]);
  });

  test("keeps Copy records on with nothing ticked, and says what to do on press (RC-12)", () => {
    mockSubmit.mockClear();
    customRender(<CopyTaxYearModal {...defaultProps} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all records" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy records" }));
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Select at least one record to copy.")).toBeDefined();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all records" }));
    expect(screen.queryByText("Select at least one record to copy.")).toBeNull();
  });

  test("shows select all as partly ticked when only some records are ticked", () => {
    const records: Array<TaxRecord> = [
      ...mockRecords,
      { ...mockRecords[0], id: "rec-2", name: "Property Flat B Rent" },
    ];
    customRender(<CopyTaxYearModal {...defaultProps} records={records} />);
    const selectAll = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Select all records",
    });
    expect(selectAll.checked).toBe(true);
    expect(selectAll.indeterminate).toBe(false);

    fireEvent.click(screen.getByRole("checkbox", { name: "Copy Property Flat B Rent" }));
    expect(selectAll.checked).toBe(false);
    expect(selectAll.indeterminate).toBe(true);

    fireEvent.click(selectAll);
    expect(selectAll.checked).toBe(true);
    expect(selectAll.indeterminate).toBe(false);
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "Copy Property Flat B Rent" }).checked,
    ).toBe(true);
  });

  test("handles close when cancelled", () => {
    const { getByText } = customRender(<CopyTaxYearModal {...defaultProps} />);

    const cancelBtn = getByText("Cancel");
    fireEvent.click(cancelBtn);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  test("is a modal dialog with an accessible name and description", () => {
    customRender(<CopyTaxYearModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog", { name: "Copy records from another tax year" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
  });

  test("closes on Escape and via the labelled close button", () => {
    const onClose = vi.fn();
    customRender(<CopyTaxYearModal {...defaultProps} onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test("keeps the wide records table inside a horizontal scroll wrapper", () => {
    customRender(<CopyTaxYearModal {...defaultProps} />);
    const region = screen.getByRole("region", { name: "Records to copy" });
    expect(region.getAttribute("tabindex")).toBe("0");
    const table = region.querySelector("table");
    expect(table).not.toBeNull();
  });

  test("traps focus inside and returns it to the trigger on close", async () => {
    customRender(<Harness modalProps={defaultProps} />);
    const trigger = screen.getByRole("button", { name: "open copy" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.querySelectorAll("[data-radix-focus-guard]").length).toBeGreaterThan(0);
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  test("leaves records with a category no list holds out of the copy, and says so", () => {
    mockSubmit.mockClear();
    const legacy: TaxRecord = {
      ...mockRecords[0],
      id: "rec-legacy",
      name: "Old rent",
      category: "Rent",
    };
    customRender(<CopyTaxYearModal {...defaultProps} records={[...mockRecords, legacy]} />);
    expect(screen.queryByDisplayValue("Old rent")).toBeNull();
    expect(
      screen.getByText(
        "Records without a category from the list are not copied. Edit them to choose one.",
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByText("Copy records"));
    const copied = jsonArray(JSON.parse(String(mockSubmit.mock.calls[0][0].records)));
    expect(copied.map((r) => stringField(r, "category"))).toEqual(["rental_income"]);
  });

  test("leaves salary records out of the copy and says so once", () => {
    mockSubmit.mockClear();
    const salary: TaxRecord = {
      ...mockRecords[0],
      id: "rec-salary",
      name: "Salary",
      source: "paye",
      category: "paye_salary",
      amount: 4000,
    };
    customRender(<CopyTaxYearModal {...defaultProps} records={[...mockRecords, salary]} />);
    expect(screen.queryByDisplayValue("Salary")).toBeNull();
    expect(screen.getByDisplayValue("Property Flat A Rent")).toBeDefined();
    expect(
      screen.getAllByText("Salary records are not copied. Your salary comes from your profile."),
    ).toHaveLength(1);
    fireEvent.click(screen.getByText("Copy records"));
    const copied = jsonArray(JSON.parse(String(mockSubmit.mock.calls[0][0].records)));
    expect(copied.map((r) => stringField(r, "category"))).toEqual(["rental_income"]);
  });

  test("says nothing about salary records when there are none", () => {
    customRender(<CopyTaxYearModal {...defaultProps} />);
    expect(screen.queryByTestId("copy-salary-skipped")).toBeNull();
  });

  test("applies every income source filter option the select renders", async () => {
    const user = userEvent.setup();
    const oneOfEach: Array<TaxRecord> = [
      mockRecords[0],
      {
        ...mockRecords[0],
        id: "rec-se",
        name: "Design work",
        source: "self-employed",
        category: "self_employed_income",
      },
      {
        ...mockRecords[0],
        id: "rec-paye",
        name: "Annual bonus",
        source: "paye",
        category: "paye_bonus",
      },
      {
        ...mockRecords[0],
        id: "rec-savings",
        name: "Bank interest",
        source: "savings",
        category: "savings_interest",
      },
    ];
    // Records each filter leaves, by name.
    const expectedNames = new Map([
      ["all", ["Annual bonus", "Bank interest", "Design work", "Property Flat A Rent"]],
      ["rental", ["Property Flat A Rent"]],
      ["self-employed", ["Design work"]],
      ["paye", ["Annual bonus"]],
      ["savings", ["Bank interest"]],
    ]);
    customRender(<CopyTaxYearModal {...defaultProps} records={oneOfEach} />);
    const filter = screen.getByLabelText<HTMLSelectElement>("Income source");
    const options = Array.from(filter.querySelectorAll("option"), (o) => o.value);
    expect(options).toHaveLength(expectedNames.size);
    // Starts on the first option, so each pick below is a change the handler sees.
    expect(filter.value).toBe(options[0]);
    for (const value of [...options.slice(1), ...options.slice(0, 1)]) {
      await user.selectOptions(filter, value);
      expect(filter.value).toBe(value);
      const shown = oneOfEach
        .flatMap((r) => (screen.queryByDisplayValue(r.name) === null ? [] : [r.name]))
        .toSorted();
      expect(shown).toEqual(expectedNames.get(value));
    }
  });
});

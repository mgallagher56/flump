import { TAX_FORM_NOT_OPENED } from "@flump/copy/selfAssessment";
import type { RateDatesTarget } from "@flump/finance-engine";
import { ToastProvider } from "@repo/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { FC } from "react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ratePeriodsDialogFile, taxRecordDialogFile } from "../taxFormFiles";
import { useRatePeriodsEditor } from "./useRatePeriodsEditor";
import { useTaxRecordEditor } from "./useTaxRecordEditor";

const OFFER: RateDatesTarget = {
  accountId: "flat",
  accountName: "Flat",
  accountRatePct: 4,
  ratePeriods: [],
  accountVersion: null,
};

const RecordPage: FC = () => {
  const editor = useTaxRecordEditor({ records: [], taxYear: "2026/27" });
  return (
    <>
      <button onClick={() => editor.openAdd("rental", "income")} type="button">
        Open
      </button>
      <button type="button">Something else</button>
      <div role="menuitem" tabIndex={-1}>
        Delete
      </div>
      {editor.dialogs}
    </>
  );
};

const RatesPage: FC = () => {
  const editor = useRatePeriodsEditor({ taxYear: "2026/27" });
  return (
    <>
      <button onClick={() => editor.open(OFFER)} type="button">
        Open
      </button>
      <button type="button">Something else</button>
      <div role="menuitem" tabIndex={-1}>
        Delete
      </div>
      {editor.dialog}
    </>
  );
};

const Stub = createRoutesStub([
  { path: "/record", Component: RecordPage },
  { path: "/rates", Component: RatesPage },
]);

interface FormFile<Form> {
  fetched: () => Form | null;
  fetch: () => Promise<Form>;
}

const show = async (address: string) => {
  render(
    <ToastProvider>
      <Stub initialEntries={[address]} />
    </ToastProvider>,
  );
  await screen.findByRole("button", { name: "Open" });
};
const press = async (name: string, role: "button" | "menuitem" = "button") => {
  await act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
};

afterEach(() => {
  vi.restoreAllMocks();
});

const opensLate = <Form,>(address: string, file: FormFile<Form>) => {
  it("says when it cannot open, and opens on the next press", async () => {
    vi.spyOn(file, "fetched").mockReturnValue(null);
    vi.spyOn(file, "fetch")
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"));
    await show(address);
    expect(screen.queryByText(TAX_FORM_NOT_OPENED.title)).toBeNull();
    await press("Open");
    expect(await screen.findByText(TAX_FORM_NOT_OPENED.title)).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
    await press("Open");
    expect(await screen.findByRole("dialog")).toBeDefined();
  });

  it.each([
    ["opens on arrival for a press that came before it", async () => {}, 1],
    [
      "stays closed when something else was pressed meanwhile",
      async () => await press("Something else"),
      0,
    ],
    [
      "stays closed when a menu's item was chosen meanwhile",
      async () => await press("Delete", "menuitem"),
      0,
    ],
  ])("%s", async (_case, meanwhile, dialogs) => {
    const fetchNow = file.fetch;
    const gate: { open: () => void } = { open: () => undefined };
    const opened = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    vi.spyOn(file, "fetched").mockReturnValue(null);
    vi.spyOn(file, "fetch").mockImplementation(async () => {
      await opened;
      return await fetchNow();
    });
    await show(address);
    await press("Open");
    expect(screen.queryByRole("dialog")).toBeNull();
    await meanwhile();
    await act(async () => {
      gate.open();
      await fetchNow();
    });
    await act(async () => {
      await fetchNow();
    });
    expect(screen.queryAllByRole("dialog")).toHaveLength(dialogs);
  });
};

describe("the record form, whose file comes after the page", () => {
  opensLate("/record", taxRecordDialogFile);
});

describe("the rate dates form, whose file comes after the page", () => {
  opensLate("/rates", ratePeriodsDialogFile);
});

import {
  INVOICE_STATUS_ROWS,
  MANY_INVOICE_STATUS_ROWS,
} from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { CountryContext } from "~/hooks/useUkRules";
import type { RolloutFeatures } from "~/utils/rollout";
import { InvoiceStatusDialog } from "./InvoiceStatusDialog";
import type { InvoiceStatusDialogProps } from "./InvoiceStatusDialog";

const renderDialog = (
  props: Partial<InvoiceStatusDialogProps> = {},
  { country = "GB", features = null }: { country?: string; features?: RolloutFeatures } = {},
) => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <CountryContext.Provider value={country}>
      <RolloutFeaturesContext.Provider value={features}>
        <InvoiceStatusDialog
          changes={INVOICE_STATUS_ROWS}
          onConfirm={onConfirm}
          onOpenChange={onOpenChange}
          open
          {...props}
        />
      </RolloutFeaturesContext.Provider>
    </CountryContext.Provider>,
  );
  return { onConfirm, onOpenChange };
};

const TAX_YEAR = /in the 2025\/26 tax year/;
const ADD_TO_TAX = /choose Add to Self Assessment/;

describe("InvoiceStatusDialog", () => {
  it("shows the first eight invoices, and every one on request", async () => {
    const user = userEvent.setup();
    renderDialog({ changes: MANY_INVOICE_STATUS_ROWS });
    expect(screen.getByRole("alertdialog", { name: "Mark 12 invoices as paid?" })).toBeDefined();
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    await user.click(screen.getByRole("button", { name: "Show all 12 invoices" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.getByText("INV-112: Harbour Ltd")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
  });

  it("names the tax year and how to add the income to Self Assessment on UK rules", () => {
    renderDialog();
    expect(screen.getByText(TAX_YEAR)).toBeDefined();
    expect(screen.getByText(ADD_TO_TAX)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });

  it("names neither for a person outside the UK", () => {
    renderDialog({}, { country: "IE" });
    expect(screen.getByText(/marked as paid on 5 Apr 2026/)).toBeDefined();
    expect(screen.queryByText(TAX_YEAR)).toBeNull();
    expect(screen.queryByText(/Self Assessment/)).toBeNull();
  });

  it("does not point to Self Assessment while that area is off", () => {
    renderDialog({}, { features: [] });
    expect(screen.getByText(TAX_YEAR)).toBeDefined();
    expect(screen.queryByText(/Self Assessment/)).toBeNull();
  });

  it("warns when the same save changes Self Assessment records", () => {
    renderDialog({ taxRecordsToo: true });
    expect(screen.getByText(/Check that none of them is for these invoices/)).toBeDefined();
    expect(screen.queryByText(ADD_TO_TAX)).toBeNull();
  });

  it("confirms only from its own button, and Cancel closes it", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows a failed save inside the dialog", () => {
    renderDialog({ error: "The changes could not be saved." });
    expect(
      within(screen.getByRole("alert")).getByText("The changes could not be saved."),
    ).toBeDefined();
  });
});

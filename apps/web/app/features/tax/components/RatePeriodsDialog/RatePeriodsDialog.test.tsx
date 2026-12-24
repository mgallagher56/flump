import { RATE_PERIOD_ERRORS } from "@flump/copy/calculatedFigures";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RatePeriodsDialog } from "./RatePeriodsDialog";
import type { RatePeriodsDialogProps } from "./RatePeriodsDialog";

const saved = [
  { startDate: "2026-10-01", endDate: "2028-09-30", ratePct: 4.49 },
  { startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 },
];

const renderDialog = (over: Partial<RatePeriodsDialogProps> = {}) => {
  const props: RatePeriodsDialogProps = {
    open: true,
    onOpenChange: vi.fn(),
    onSave: vi.fn(),
    accountName: "Flat 2 mortgage",
    accountRatePct: 5.1,
    saved,
    taxYear: "2026/27",
    ...over,
  };
  return { props, ...render(<RatePeriodsDialog {...props} />) };
};

describe("RatePeriodsDialog", () => {
  it("shows the saved rates and the mortgage's own rate for other days", () => {
    renderDialog();
    expect(screen.getByText(/On any other day, the estimate uses this mortgage's 5.1% rate./)).toBe(
      screen.getByText(/Add each rate your lender charged/),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByLabelText("Rate 1")).toHaveProperty("value", "4.49");
  });

  it("asks for every day to be covered when the mortgage has no rate of its own", () => {
    renderDialog({ accountRatePct: null, saved: [] });
    expect(
      screen.getByText(
        /This mortgage has no rate saved, so cover every day from 1 April 2026 to 31 March 2027./,
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("saves the rows, earliest first", () => {
    const { props } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Save rate dates" }));
    expect(props.onSave).toHaveBeenCalledWith([saved[1], saved[0]]);
  });

  it("removes a row and saves what is left; removing every row clears them", () => {
    const { props } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Remove rate 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Save rate dates" }));
    expect(props.onSave).toHaveBeenLastCalledWith([saved[1]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove rate 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Save rate dates" }));
    expect(props.onSave).toHaveBeenLastCalledWith([]);
  });

  it("adds a blank row, which blocks nothing until it is half filled", () => {
    const { props } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Add a rate" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.change(screen.getByLabelText("Rate 3"), { target: { value: "6" } });
    fireEvent.blur(screen.getByLabelText("Rate 3"));
    fireEvent.click(screen.getByRole("button", { name: "Save rate dates" }));
    expect(screen.getByRole("alert").textContent).toContain(RATE_PERIOD_ERRORS.incomplete);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("shows the page's save error, and waits while a save is on its way", () => {
    renderDialog({ saveError: "We could not save that.", pending: true });
    expect(within(screen.getByRole("alert")).getByText("We could not save that.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Save rate dates" }).getAttribute("aria-disabled"),
    ).toBe("true");
  });
});

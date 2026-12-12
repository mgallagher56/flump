import { selectPensionRateShare } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { PensionWidget } from "./PensionWidget";
import type { PensionWidgetProps } from "./PensionWidget";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const data: PensionWidgetProps["data"] = {
  totalPensionBalance: 30_000,
  potsCount: 2,
  employeePercent: 5,
  employerPercent: 3,
  rateShare: selectPensionRateShare(5, 3),
};

const renderWidget = (props: PensionWidgetProps) =>
  render(
    <MemoryRouter>
      <PensionWidget {...props} />
    </MemoryRouter>,
  );

describe("PensionWidget", () => {
  it("with no pot, offers Pension's own add form, not the Accounts page", () => {
    renderWidget({ data: { ...data, potsCount: 0, totalPensionBalance: 0 } });
    expect(screen.getByRole("link", { name: /Add a pension/ }).getAttribute("href")).toBe(
      "/app/pension?add=1",
    );
  });

  it("shows the pots total when the strip does not", () => {
    renderWidget({ data });
    expect(screen.getByText("£30,000")).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows the contribution rate when the strip already has the pot", () => {
    renderWidget({ data, potInStrip: true });
    expect(screen.queryByText("£30,000")).toBeNull();
    expect(screen.getByText("8%")).toBeTruthy();
  });

  it('reads "Not set" when the rates are not saved', () => {
    renderWidget({ data: { ...data, employeePercent: null, rateShare: null }, potInStrip: true });
    expect(screen.getByText("Not set")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Add contribution rates/ })).toBeTruthy();
  });

  it("uses engine-built rateShare without computing a sum or working in the browser", () => {
    const rateShare = selectPensionRateShare(5, 3);
    const { rerender } = render(
      <MemoryRouter>
        <PensionWidget data={{ ...data, rateShare: null }} potInStrip />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole("button", { name: "How paid in as a share of pay is worked out" }),
    ).toBeNull();
    expect(screen.getByText("Not set")).toBeTruthy();

    rerender(
      <MemoryRouter>
        <PensionWidget data={{ ...data, rateShare }} potInStrip />
      </MemoryRouter>,
    );
    expect(screen.getByText("8%")).toBeTruthy();
    const trigger = screen.getByRole("button", {
      name: "How paid in as a share of pay is worked out",
    });
    expect(trigger.getAttribute("data-working-id")).toBe("widget-pension-rate-share-working");
  });

  it("the working ends on the share the card shows, 8.9% for 5.5% and 3.39%", async () => {
    const rateShare = selectPensionRateShare(5.5, 3.39);
    renderWidget({ data: { ...data, rateShare }, potInStrip: true });
    expect(screen.getByText("8.9%")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "How paid in as a share of pay is worked out" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Paid in as a share of pay 8.89%");
    expect(dialog.textContent).toContain("Shown as 8.9%.");
  });
});

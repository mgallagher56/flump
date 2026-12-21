import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { CalculatedInterestOffer } from "../../linkedAccounts";
import { CalculatedFigures } from "./CalculatedFigures";

const mortgage: CalculatedInterestOffer = {
  kind: "mortgage_interest",
  accountId: "m1",
  accountName: "Flat 2 mortgage",
  ratePct: 4.5,
  amount: 6750,
  sharePercent: 100,
  ratePeriods: [],
  usesRatePeriods: false,
  accountVersion: null,
};
const savings: CalculatedInterestOffer = {
  kind: "savings_interest",
  accountId: "s1",
  accountName: "Easy access",
  ratePct: 4,
  amount: 785.7,
  sharePercent: 50,
  ratePeriods: [],
  usesRatePeriods: false,
  accountVersion: null,
};

describe("CalculatedFigures", () => {
  it("shows the estimated mortgage interest, what it rests on and its limits", () => {
    render(<CalculatedFigures offers={[mortgage]} taxYear="2026/27" onAdd={vi.fn()} />);
    const card = screen.getByTestId("calculated-figure-m1");
    expect(card.textContent).toContain("Estimated mortgage interest for 2026/27: £6,750.00");
    expect(card.textContent).toContain(
      "An estimate from this mortgage's monthly balances and its 4.5% rate. Check it against your lender's yearly statement.",
    );
    expect(card.textContent).toContain(
      "Only interest on borrowing for the let property counts towards this estimate. If the rate changed during the year, set the dates of each rate.",
    );
    expect(card.textContent).toContain("Flat 2 mortgage");
  });

  it("says the dated rates were used once rate periods cover the year", () => {
    render(
      <CalculatedFigures
        offers={[{ ...mortgage, usesRatePeriods: true }]}
        taxYear="2026/27"
        onAdd={vi.fn()}
        onEditRateDates={vi.fn()}
      />,
    );
    const card = screen.getByTestId("calculated-figure-m1");
    expect(card.textContent).toContain(
      "An estimate from this mortgage's monthly balances and the rates you set for each date range.",
    );
    expect(card.textContent).not.toContain("4.5% rate");
    expect(card.textContent).not.toContain("set the dates of each rate");
    expect(within(card).getByRole("button", { name: "Edit rate dates: Flat 2 mortgage" })).toBe(
      within(card).getByText("Edit rate dates").closest("button"),
    );
  });

  it("opens the mortgage's rate dates, and offers none on a savings card", () => {
    const onEditRateDates = vi.fn();
    render(
      <CalculatedFigures
        offers={[mortgage, savings]}
        taxYear="2026/27"
        onAdd={vi.fn()}
        onEditRateDates={onEditRateDates}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Set rate dates: Flat 2 mortgage" }));
    expect(onEditRateDates).toHaveBeenCalledWith(mortgage);
    expect(
      within(screen.getByTestId("calculated-figure-s1")).queryByRole("button", {
        name: /rate dates/,
      }),
    ).toBeNull();
  });

  it("has no rate dates button when the page gives no way to open them", () => {
    render(<CalculatedFigures offers={[mortgage]} taxYear="2026/27" onAdd={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /rate dates/ })).toBeNull();
  });

  it("shows the estimated savings interest at the person's share", () => {
    render(<CalculatedFigures offers={[savings]} taxYear="2026/27" onAdd={vi.fn()} />);
    const card = screen.getByTestId("calculated-figure-s1");
    expect(card.textContent).toContain(
      "Estimated savings interest for 2026/27: £785.70 (your share)",
    );
    expect(card.textContent).toContain(
      "An estimate from this account's monthly balances and its 4% rate. Interest paid once a year may count in a different tax year.",
    );
  });

  it("says no share on a sole account", () => {
    render(
      <CalculatedFigures
        offers={[{ ...savings, sharePercent: 100 }]}
        taxYear="2026/27"
        onAdd={vi.fn()}
      />,
    );
    expect(screen.getByTestId("calculated-figure-s1").textContent).not.toContain("your share");
  });

  it("adds the figure as a record when asked", () => {
    const onAdd = vi.fn();
    render(<CalculatedFigures offers={[mortgage, savings]} taxYear="2026/27" onAdd={onAdd} />);
    fireEvent.click(
      within(screen.getByTestId("calculated-figure-m1")).getByRole("button", {
        name: /^Add this estimate as a record/,
      }),
    );
    expect(onAdd).toHaveBeenCalledWith(mortgage);
  });

  it("links each button to its card's estimate line", () => {
    render(<CalculatedFigures offers={[mortgage, savings]} taxYear="2026/27" onAdd={vi.fn()} />);
    for (const [id, text] of [
      ["m1", "An estimate from this mortgage's monthly balances"],
      ["s1", "An estimate from this account's monthly balances"],
    ] as const) {
      const button = within(screen.getByTestId(`calculated-figure-${id}`)).getByRole("button", {
        name: /^Add this estimate as a record/,
      });
      expect(button.textContent).toBe("Add this estimate as a record");
      const describedBy = button.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy ?? "")?.textContent).toContain(text);
    }
  });

  it("disables the buttons while a save is on its way", () => {
    render(<CalculatedFigures offers={[mortgage]} pending taxYear="2026/27" onAdd={vi.fn()} />);
    expect(
      (screen.getByRole("button", { name: /Add this estimate as a record/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("draws nothing with no figure to offer", () => {
    const { container } = render(
      <CalculatedFigures offers={[]} taxYear="2026/27" onAdd={vi.fn()} />,
    );
    expect(container.textContent).toBe("");
  });
});

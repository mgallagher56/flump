import { solvePropertyPrice } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StampDutyEstimate } from "./StampDutyEstimate";
import type { StampDutyEstimateProps, StampDutyFromEstimate } from "./StampDutyEstimate";

const Stateful = (initial: Partial<StampDutyEstimateProps>) => {
  const [propertyPriceGbp, setPrice] = useState<number | null>(initial.propertyPriceGbp ?? null);
  const [jurisdiction, setJurisdiction] = useState(initial.jurisdiction ?? null);
  const [ftb, setFtb] = useState<boolean | null>(initial.allFirstTimeBuyersMainHome ?? null);
  return (
    <StampDutyEstimate
      allFirstTimeBuyersMainHome={ftb}
      defaultOpen={initial.defaultOpen ?? true}
      jurisdiction={jurisdiction}
      propertyPriceGbp={propertyPriceGbp}
      onAllFirstTimeBuyersMainHomeChange={setFtb}
      onJurisdictionChange={setJurisdiction}
      onPropertyPriceChange={setPrice}
      fromEstimate={initial.fromEstimate}
    />
  );
};

/** SDLT England, not first-time: £225,000 loan, £27,500 deposit -> price £250,000, tax £2,500. */
const solvedAt250k = solvePropertyPrice({
  loanGbp: 225_000,
  depositGbp: 27_500,
  jurisdiction: "ENGLAND_NI",
});
/** SDLT England: £200,000 loan, £27,500 deposit -> price £225,491, tax £2,009 (floored). */
const solvedAt225k = solvePropertyPrice({
  loanGbp: 200_000,
  depositGbp: 27_500,
  jurisdiction: "ENGLAND_NI",
});
/** SDLT England: £300,000 loan, £4,000 deposit; tax at £300,000 = £5,000, so short by £1,000. */
const shortAt300k = solvePropertyPrice({
  loanGbp: 300_000,
  depositGbp: 4000,
  jurisdiction: "ENGLAND_NI",
});

const resultText = () => screen.getByTestId("stamp-duty-result").textContent ?? "";
const emptyText = () => screen.getByTestId("stamp-duty-empty").textContent ?? "";

describe("StampDutyEstimate with a price from the loan estimate (E39 S1c)", () => {
  const empty: StampDutyFromEstimate = { low: null, high: null };

  it("asks for no price of its own and prompts for the place first", () => {
    render(<Stateful fromEstimate={empty} />);
    expect(screen.queryByLabelText(/Property price/)).toBeNull();
    expect(screen.getByTestId("stamp-duty-basis").textContent).toBe(
      "Stamp duty is worked out on the property price in your estimate above and comes off your deposit with other buying costs.",
    );
    expect(emptyText()).toBe("Choose where the property is to see an estimate.");
  });

  it("prompts for the first-time buyer answer once the place is chosen", () => {
    render(<Stateful fromEstimate={empty} jurisdiction="ENGLAND_NI" />);
    expect(emptyText()).toBe("Answer the first-time buyer question to see an estimate.");
  });

  it("asks for a rate when every answer is in but the estimate has no result", () => {
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        fromEstimate={empty}
        jurisdiction="ENGLAND_NI"
      />,
    );
    expect(emptyText()).toBe(
      "No default rate fits once the tax comes off your deposit. Enter an interest rate to see an estimate.",
    );
  });

  it("shows one figure when the estimate has one price", () => {
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        fromEstimate={{ low: solvedAt250k, high: solvedAt250k }}
        jurisdiction="ENGLAND_NI"
      />,
    );
    expect(resultText()).toContain("Estimated stamp duty: ~£2,500");
    expect(resultText()).toContain("Rates in effect from 1 April 2025.");
    expect(screen.queryByTestId("stamp-duty-short")).toBeNull();
  });

  it("shows a range when the estimate has two prices", () => {
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        fromEstimate={{ low: solvedAt225k, high: solvedAt250k }}
        jurisdiction="ENGLAND_NI"
      />,
    );
    expect(resultText()).toContain("Estimated stamp duty: ~£2,009 to ~£2,500");
  });

  it("says when the deposit does not cover the tax, for one figure and at the higher end", () => {
    // Two separate results for one loan, as the engine returns for a single rate.
    const shortAgain = solvePropertyPrice({
      loanGbp: 300_000,
      depositGbp: 4000,
      jurisdiction: "ENGLAND_NI",
    });
    const { unmount } = render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        fromEstimate={{ low: shortAt300k, high: shortAgain }}
        jurisdiction="ENGLAND_NI"
      />,
    );
    expect(resultText()).toContain("Estimated stamp duty: ~£5,000");
    expect(screen.getByTestId("stamp-duty-short").textContent).toBe(
      "Your deposit, less other buying costs, does not cover this, so no property price is shown.",
    );
    unmount();
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        fromEstimate={{ low: solvedAt250k, high: shortAt300k }}
        jurisdiction="ENGLAND_NI"
      />,
    );
    expect(resultText()).toContain("Estimated stamp duty: ~£2,500 to ~£5,000");
    expect(screen.getByTestId("stamp-duty-short").textContent).toBe(
      "At the higher estimate, your deposit, less other buying costs, does not cover this, so no property price is shown.",
    );
  });
});

describe("StampDutyEstimate", () => {
  it("starts closed and opens with its disclosure button", () => {
    render(<Stateful defaultOpen={false} />);
    const button = screen.getByTestId("stamp-duty-toggle");
    expect(button.textContent).toContain("Stamp duty estimate");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBeNull();
    expect(screen.queryByTestId("stamp-duty-panel")).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe("stamp-duty-panel");
    expect(screen.getByTestId("stamp-duty-panel").getAttribute("data-testid")).toBe(
      "stamp-duty-panel",
    );
    expect(screen.getByText("Where is the property?").tagName).toBe("LEGEND");
  });

  it("has no place chosen at first, even with a price typed", () => {
    render(<Stateful propertyPriceGbp={250_000} />);
    for (const name of ["England or Northern Ireland", "Scotland", "Wales"]) {
      expect((screen.getByRole("radio", { name }) as HTMLInputElement).checked).toBe(false);
    }
    expect(emptyText()).toBe("Choose where the property is to see an estimate.");
  });

  it("shows the SDLT line in whole pounds with the dates from the result", () => {
    // SDLT £250,000, not first-time: 0% to £125,000; 2% x 125,000 = £2,500.
    render(<Stateful allFirstTimeBuyersMainHome={false} propertyPriceGbp={250_000} />);
    fireEvent.click(screen.getByRole("radio", { name: "England or Northern Ireland" }));
    expect(resultText()).toContain("Estimated stamp duty: ~£2,500");
    expect(resultText()).toContain("Rates in effect from 1 April 2025.");
    expect(resultText()).toContain("Sources checked on 22 November 2026.");
  });

  it("shows the SDLT total floored to whole pounds by the engine", () => {
    // SDLT £250,075: 2% x 125,000 = £2,500; 5% x 75 = £3.75; total £2,503.75, floored to £2,503.
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        jurisdiction="ENGLAND_NI"
        propertyPriceGbp={250_075}
      />,
    );
    expect(resultText()).toContain("~£2,503");
    expect(resultText()).not.toContain("2,503.75");
  });

  it("keeps pence for LBTT and uses the tax's own name", () => {
    // LBTT £145,050.50, standard: 2% x (145,050.50 - 145,000) = 2% x 50.50 = £1.01.
    render(
      <Stateful
        allFirstTimeBuyersMainHome={false}
        jurisdiction="SCOTLAND"
        propertyPriceGbp={145_050.5}
      />,
    );
    expect(resultText()).toContain("Estimated Land and Buildings Transaction Tax: ~£1.01");
    expect(resultText()).toContain("Rates in effect from 1 April 2021.");
  });

  it("asks the first-time buyer question in Scotland and applies relief on yes", () => {
    // LBTT £200,000, first-time buyer: 0% to £175,000; 2% x 25,000 = £500.
    // LBTT £200,000, standard: 2% x (200,000 - 145,000) = 2% x 55,000 = £1,100.
    render(<Stateful jurisdiction="SCOTLAND" propertyPriceGbp={200_000} />);
    expect(emptyText()).toBe("Answer the first-time buyer question to see an estimate.");
    expect(
      screen.getByText("Are all the buyers first-time buyers, buying this as their main home?")
        .tagName,
    ).toBe("LEGEND");
    fireEvent.click(screen.getByRole("radio", { name: "Yes" }));
    expect(resultText()).toContain("~£500");
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    expect(resultText()).toContain("~£1,100");
  });

  it("does not ask the first-time buyer question in Wales and uses LTT", () => {
    // LTT £300,000: 6% x 75,000 = £4,500.
    render(<Stateful jurisdiction="WALES" propertyPriceGbp={300_000} />);
    expect(screen.queryByRole("radio", { name: "Yes" })).toBeNull();
    expect(resultText()).toContain("Estimated Land Transaction Tax: ~£4,500");
    expect(resultText()).toContain("Rates in effect from 10 October 2022.");
  });

  it("asks for a price when none is typed and says what is not modelled", () => {
    render(<Stateful jurisdiction="ENGLAND_NI" />);
    expect(emptyText()).toBe("Enter a property price to see an estimate.");
    expect(screen.getByTestId("stamp-duty-estimate").textContent).toContain(
      "This is for a main home where no buyer owns another home. Higher rates for additional homes and for buyers who are not UK residents are not included.",
    );
  });

  it("reports choices to its handlers", () => {
    const onJurisdictionChange = vi.fn();
    const onAllFirstTimeBuyersMainHomeChange = vi.fn();
    render(
      <StampDutyEstimate
        allFirstTimeBuyersMainHome={null}
        defaultOpen
        jurisdiction="ENGLAND_NI"
        propertyPriceGbp={250_000}
        onAllFirstTimeBuyersMainHomeChange={onAllFirstTimeBuyersMainHomeChange}
        onJurisdictionChange={onJurisdictionChange}
        onPropertyPriceChange={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Wales" }));
    expect(onJurisdictionChange).toHaveBeenCalledWith("WALES");
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    expect(onAllFirstTimeBuyersMainHomeChange).toHaveBeenCalledWith(false);
  });
});

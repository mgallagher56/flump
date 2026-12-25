import { newHomeChart } from "@flump/api-contract";
import { EXAMPLE_LEFT_OVER } from "@flump/copy/plusExample";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import {
  ChatPicture,
  InvoicesPicture,
  NextYearsPicture,
  PlansPicture,
  ReceiptsPicture,
  WorkToCheckPicture,
} from "./PlusPictures";

/** The example household's year, as the chart on the same page draws it. */
const year = () => {
  const figures = selectHomeChart(newHomeChart("inAndOut", "year"), exampleHomeCharts());
  if (figures.kind !== "inAndOut") {
    throw new Error("expected the year ahead");
  }
  return figures.months;
};

describe("the pictures on the Plus page", () => {
  it("are hidden from screen readers, which read the words beside them", () => {
    const { container } = render(
      <>
        <PlansPicture />
        <NextYearsPicture />
        <ChatPicture />
        <InvoicesPicture />
        <ReceiptsPicture />
        <WorkToCheckPicture />
      </>,
    );
    expect(container.children).toHaveLength(6);
    for (const picture of container.children) {
      expect(picture.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("show what is left over in the same year as the chart, and with a pay rise from January", () => {
    const months = year();
    expect(months).toHaveLength(12);
    const yours = months.reduce((sum, { leftOver }) => sum + leftOver, 0);
    expect(EXAMPLE_LEFT_OVER.yours).toBe(yours);
    // The new job pays £261 a month more from January, the second of the 12 months.
    expect(EXAMPLE_LEFT_OVER.withPlan).toBe(yours + 261 * 11);
    render(<PlansPicture />);
    expect(screen.getByText("£3,684")).toBeDefined();
    expect(screen.getByText("£6,555")).toBeDefined();
  });

  it("answer with the example household's own figures", () => {
    // £812 for housing out of £2,469 of pay: 812 / 2,469 = 32.9%.
    const [first] = year();
    expect(first?.moneyIn).toBe(2469);
    const { container } = render(<ChatPicture />);
    expect(container.textContent).toContain("£812 a month. That is 33% of the £2,469");
  });

  it("draw three invoices on the free plan, and 11 receipts past the 20 it holds", () => {
    render(<InvoicesPicture />);
    expect(screen.getByText("3 a month on the free plan")).toBeDefined();
    const { container } = render(<ReceiptsPicture />);
    expect(container.querySelectorAll("svg")).toHaveLength(31);
    expect(screen.getByText("The free plan holds 20.")).toBeDefined();
  });
});

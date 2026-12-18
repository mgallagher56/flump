import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PayDayFigures } from "./PayDayFigures";

describe("PayDayFigures", () => {
  it("says what one weekly pay day brings, before and after tax", () => {
    render(
      <PayDayFigures
        figures={{ frequency: "weekly", payDays: 52, takeHome: 425, payBeforeTax: 520 }}
      />,
    );
    expect(screen.getByTestId("pay-day-figures").textContent).toBe(
      "Each pay day: about £425 take-home a week, from £520 before tax.",
    );
  });

  it("names the 2-week and 4-week rhythms", () => {
    const { rerender } = render(
      <PayDayFigures
        figures={{ frequency: "fortnightly", payDays: 26, takeHome: 1850, payBeforeTax: 2300 }}
      />,
    );
    expect(screen.getByTestId("pay-day-figures").textContent).toBe(
      "Each pay day: about £1,850 take-home every 2 weeks, from £2,300 before tax.",
    );
    rerender(
      <PayDayFigures
        figures={{ frequency: "four-weekly", payDays: 13, takeHome: 1538, payBeforeTax: null }}
      />,
    );
    expect(screen.getByTestId("pay-day-figures").textContent).toBe(
      "Each pay day: about £1,538 take-home every 4 weeks.",
    );
  });

  it("shows nothing for monthly pay", () => {
    const { container } = render(<PayDayFigures figures={null} />);
    expect(container.textContent).toBe("");
  });
});

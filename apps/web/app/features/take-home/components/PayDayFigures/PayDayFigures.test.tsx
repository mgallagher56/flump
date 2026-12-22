import { PAY_DAY_AVERAGE_NOTE } from "@flump/copy/pay";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PayDayFigures } from "./PayDayFigures";

describe("PayDayFigures", () => {
  it("says what one weekly pay day brings, and that a month is an average", () => {
    render(<PayDayFigures figures={{ frequency: "weekly", payDays: 52, takeHome: 425 }} />);
    expect(screen.getByText("Each pay day: about £425 take-home a week.")).toBeDefined();
    expect(screen.getByText(PAY_DAY_AVERAGE_NOTE)).toBeDefined();
  });

  it("names the 2-week and 4-week rhythms", () => {
    const { rerender } = render(
      <PayDayFigures figures={{ frequency: "fortnightly", payDays: 26, takeHome: 1850 }} />,
    );
    expect(screen.getByText("Each pay day: about £1,850 take-home every 2 weeks.")).toBeDefined();
    rerender(<PayDayFigures figures={{ frequency: "four-weekly", payDays: 13, takeHome: 1538 }} />);
    expect(screen.getByText("Each pay day: about £1,538 take-home every 4 weeks.")).toBeDefined();
  });

  it("twice a month: every month has 2 pay days, so no average note", () => {
    render(<PayDayFigures figures={{ frequency: "twice-monthly", payDays: 24, takeHome: 921 }} />);
    expect(screen.getByText("Each pay day: about £921 take-home twice a month.")).toBeDefined();
    expect(screen.queryByText(PAY_DAY_AVERAGE_NOTE)).toBeNull();
  });

  it("shows nothing for monthly pay", () => {
    const { container } = render(<PayDayFigures figures={null} />);
    expect(container.textContent).toBe("");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { PaymentsOnAccountCard } from "./PaymentsOnAccountCard";

const option = (name: RegExp) => screen.getByRole("radio", { name });

describe("PaymentsOnAccountCard", () => {
  it("does not render when tax is 0", () => {
    const { container } = render(
      <PaymentsOnAccountCard annualSelfAssessmentTax={0} taxYear="2026/27" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("starts on payments on account, marked expected, when the bill is £1,000 or more", () => {
    // £4,800 bill: half is £2,400. January 4,800 + 2,400 = £7,200; July £2,400.
    render(<PaymentsOnAccountCard annualSelfAssessmentTax={4800} taxYear="2026/27" />);
    expect(option(/^Payments on account \(expected\)$/)).toHaveProperty("checked", true);
    expect(option(/^All at once$/)).toHaveProperty("checked", false);
    expect(screen.getByText("Due 31 January 2028")).not.toBeNull();
    expect(screen.getByText("Due 31 July 2028")).not.toBeNull();
    expect(screen.getByText("£7,200")).not.toBeNull();
    expect(screen.getByText("£2,400")).not.toBeNull();
  });

  it("shows the bill alone on 31 January when all at once is chosen", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <PaymentsOnAccountCard annualSelfAssessmentTax={4800} taxYear="2026/27" />,
    );
    await user.click(option(/^All at once$/));
    expect(screen.getByText("Due 31 January 2028")).not.toBeNull();
    expect(screen.getByText("£4,800")).not.toBeNull();
    expect(screen.queryByText("Due 31 July 2028")).toBeNull();
    expect(container.textContent).not.toContain("£7,200");
    // Not an opt-out: the note says when HMRC asks for payments on account (A8 review).
    expect(
      screen.getByText(
        "HMRC asks for payments on account when the bill is £1,000 or more and less than 80% of your tax for the year was taken at source.",
      ),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("so this estimate expects them");
  });

  it("says the January amount assumes no payments on account were made for the year", async () => {
    const user = userEvent.setup();
    render(<PaymentsOnAccountCard annualSelfAssessmentTax={4800} taxYear="2026/27" />);
    const assumption = "Assumes you made no payments on account for 2026/27.";
    expect(screen.getByText(assumption)).not.toBeNull();
    await user.click(option(/^All at once$/));
    expect(screen.getByText(assumption)).not.toBeNull();
  });

  it("names the card's own tax year in the assumption", () => {
    render(<PaymentsOnAccountCard annualSelfAssessmentTax={800} taxYear="2025/26" />);
    expect(screen.getByText("Assumes you made no payments on account for 2025/26.")).not.toBeNull();
  });

  it("keeps the expected reason when payments on account are chosen but one payment is expected", async () => {
    const user = userEvent.setup();
    render(<PaymentsOnAccountCard annualSelfAssessmentTax={800} taxYear="2026/27" />);
    await user.click(option(/^Payments on account$/));
    expect(screen.getByText(/when the bill is under £1,000/)).not.toBeNull();
  });

  it("expects payments on account at exactly £1,000", () => {
    // Half of £1,000 is £500: January £1,500, July £500.
    render(<PaymentsOnAccountCard annualSelfAssessmentTax={1000} taxYear="2026/27" />);
    expect(option(/^Payments on account \(expected\)$/)).toHaveProperty("checked", true);
    expect(screen.getByText("£1,500")).not.toBeNull();
    expect(screen.getByText("£500")).not.toBeNull();
  });

  it("expects one payment when more than 80% of the tax is taken at source", () => {
    // £9,000 at source of £11,000 is about 82%, more than 80%.
    const { container } = render(
      <PaymentsOnAccountCard
        annualSelfAssessmentTax={2000}
        taxDeductedAtSource={9000}
        taxYear="2026/27"
      />,
    );
    expect(option(/^All at once \(expected\)$/)).toHaveProperty("checked", true);
    expect(screen.getByText("£2,000")).not.toBeNull();
    expect(
      screen.getByText(/more than 80% of your tax for the year is taken at source/),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("£3,000");
  });

  it("expects one payment under £1,000 and still shows payments on account when chosen", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <PaymentsOnAccountCard annualSelfAssessmentTax={800} taxYear="2026/27" />,
    );
    expect(option(/^All at once \(expected\)$/)).toHaveProperty("checked", true);
    expect(screen.getByText(/when the bill is under £1,000/)).not.toBeNull();
    expect(container.textContent).not.toContain("£0");
    // Half of £800 is £400: January 800 + 400 = £1,200; July £400.
    await user.click(option(/^Payments on account$/));
    expect(screen.getByText("£1,200")).not.toBeNull();
    expect(screen.getByText("£400")).not.toBeNull();
    expect(screen.getByText("Due 31 July 2028")).not.toBeNull();
  });
});

import { setDisplayCurrency } from "@flump/format";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { formatAxisCurrency } from "../../charts/formatAxisCurrency";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { Money } from "./Money";

describe("amounts for a person in euros", () => {
  beforeEach(() => setDisplayCurrency("EUR"));
  afterEach(() => setDisplayCurrency(null));

  it("Money writes euros, with pence and signs as in pounds", () => {
    const { container } = render(<Money value={1234} />);
    expect(container.textContent).toBe("€1,234");
    expect(render(<Money fractionDigits={2} value={-1234.5} />).container.textContent).toContain(
      "€1,234.50",
    );
  });

  it("a chart axis writes euros", () => {
    expect(formatAxisCurrency(12_000)).toContain("€");
    expect(formatAxisCurrency(12_000)).not.toContain("£");
  });

  it("an amount field shows a euro sign and takes one typed or pasted", () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <CurrencyInput aria-label="Balance" value={null} onValueChange={onValueChange} />,
    );
    expect(container.textContent).toContain("€");
    expect(container.textContent).not.toContain("£");
    fireEvent.change(screen.getByLabelText("Balance"), { target: { value: "€1,250.50" } });
    expect(onValueChange).toHaveBeenLastCalledWith(1250.5);
  });
});

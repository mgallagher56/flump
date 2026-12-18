import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PayChangeScenario } from "./PayChangeScenario";

const TAKES_IT_ALL = /This is more than your monthly amount/;

describe("<PayChangeScenario />", () => {
  it("shows the extra take-home pay a month from a rise, as the forecast adds it", () => {
    render(<PayChangeScenario monthlyAmount={200} monthlyChange={230} onRemove={vi.fn()} />);
    expect(
      screen.getByText(/Estimated extra take-home pay from the pay rise you tried:/).textContent,
    ).toBe(
      "Estimated extra take-home pay from the pay rise you tried: £230 a month, added to what you save",
    );
    expect(screen.queryByText(TAKES_IT_ALL)).toBeNull();
  });

  it("shows less pay as a fall taken off what you save, with no minus sign in the words", () => {
    render(<PayChangeScenario monthlyAmount={300} monthlyChange={-284} onRemove={vi.fn()} />);
    expect(
      screen.getByText(/Estimated fall in take-home pay from the lower pay you tried:/).textContent,
    ).toBe(
      "Estimated fall in take-home pay from the lower pay you tried: £284 a month, taken off what you save",
    );
    // 300 - 284 = 16 a month still goes in: no note.
    expect(screen.queryByText(TAKES_IT_ALL)).toBeNull();
  });

  it("says when less pay takes more than the monthly amount, on the edge both ways", () => {
    // 284 - 284 = 0: exactly all of it, nothing below £0, so no note.
    const { rerender } = render(
      <PayChangeScenario monthlyAmount={284} monthlyChange={-284} onRemove={vi.fn()} />,
    );
    expect(screen.queryByText(TAKES_IT_ALL)).toBeNull();
    // 283 - 284 = -1: more than the monthly amount.
    rerender(<PayChangeScenario monthlyAmount={283} monthlyChange={-284} onRemove={vi.fn()} />);
    expect(screen.getByText(TAKES_IT_ALL).textContent).toBe(
      "This is more than your monthly amount, so the estimate pays in £0 a month.",
    );
    // An empty monthly amount is £0, so any fall takes more than it.
    rerender(<PayChangeScenario monthlyAmount={null} monthlyChange={-10} onRemove={vi.fn()} />);
    expect(screen.getByText(TAKES_IT_ALL)).not.toBeNull();
  });

  it("can be removed", () => {
    const onRemove = vi.fn();
    render(<PayChangeScenario monthlyAmount={200} monthlyChange={-230} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove pay change" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

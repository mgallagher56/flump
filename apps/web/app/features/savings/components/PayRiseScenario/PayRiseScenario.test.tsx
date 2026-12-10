import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PayRiseScenario } from "./PayRiseScenario";

describe("<PayRiseScenario />", () => {
  it("shows the extra take-home pay a month, as the forecast adds it", () => {
    render(<PayRiseScenario monthlyIncrease={230} onRemove={vi.fn()} />);
    expect(
      screen.getByText(/Estimated extra take-home pay from the pay rise you tried:/).textContent,
    ).toBe(
      "Estimated extra take-home pay from the pay rise you tried: £230 a month, added to what you save",
    );
  });

  it("can be removed", () => {
    const onRemove = vi.fn();
    render(<PayRiseScenario monthlyIncrease={230} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole("button", { name: /Remove/ }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

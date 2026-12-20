import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { GoingOutShareLabel } from "./GoingOutShareLabel";

describe("GoingOutShareLabel", () => {
  it("shows the whole-percent share and says what it is a share of", () => {
    // 450 / 1,800 = 25%.
    render(<GoingOutShareLabel goingOut={1800} id="share" monthly={450} />);
    const label = screen.getByTestId("share");
    expect(label.textContent).toBe("25% of going out, ");
    expect(label.className).toMatch(/tabular-nums/);
  });

  it('shows "<1%" for a share under half a percent', () => {
    // 4 / 1,000 = 0.4%.
    render(<GoingOutShareLabel goingOut={1000} id="share" monthly={4} />);
    expect(screen.getByTestId("share").textContent).toBe("<1% of going out, ");
  });

  it("shows nothing while going out is unknown or the amount is £0", () => {
    const { container, rerender } = render(<GoingOutShareLabel goingOut={null} monthly={100} />);
    expect(container.innerHTML).toBe("");
    rerender(<GoingOutShareLabel goingOut={1000} monthly={0} />);
    expect(container.innerHTML).toBe("");
  });
});

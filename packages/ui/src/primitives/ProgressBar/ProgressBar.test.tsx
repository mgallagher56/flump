import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { ProgressBar } from "./ProgressBar";

describe("ProgressBar Primitive", () => {
  it("renders with proper ARIA attributes and percentage display", () => {
    render(
      <ProgressBar
        label="ISA Allowance Used"
        max={20_000}
        showPercent
        value={15_000}
        variant="positive"
      />,
    );

    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("15000");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("20000");
    expect(bar.getAttribute("aria-valuetext")).toBe("75%");
    expect(screen.getByText("75%")).toBeDefined();
  });

  it("formats the default value text en-GB and speaks it as 'X of Y'", () => {
    render(<ProgressBar label="Emergency fund" max={12_000} value={4500} />);
    expect(screen.getByText("4,500 / 12,000")).toBeDefined();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe("4,500 of 12,000");
  });

  it("uses a custom valueText and valueDisplay", () => {
    render(
      <ProgressBar
        label="ISA"
        max={20_000}
        value={5000}
        valueDisplay="£5,000 of £20,000"
        valueText="£5,000 of £20,000 used"
      />,
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "£5,000 of £20,000 used",
    );
  });

  it("clamps out of range values and keeps the fill width in a custom property only", () => {
    const { container } = render(<ProgressBar max={100} value={250} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    const fill = domAs(bar.firstElementChild, HTMLElement);
    expect(fill.getAttribute("style")).toContain("--progress-value: 100%");
    expect(container.querySelectorAll("[style]")).toHaveLength(1);
  });

  it("treats a non-positive max as 100 and a negative value as 0", () => {
    render(<ProgressBar max={0} value={-5} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
  });

  it("sets the fill width through --progress-value", () => {
    render(<ProgressBar max={200} value={50} />);
    const fill = domAs(screen.getByRole("progressbar").firstElementChild, HTMLElement);
    expect(fill.style.getPropertyValue("--progress-value")).toBe("25%");
  });

  it("honours the deprecated height prop as an exact pixel height", () => {
    render(<ProgressBar height={4} value={10} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.style.getPropertyValue("--progress-height")).toBe("4px");
  });

  it("sets no height property when height is not given", () => {
    render(<ProgressBar value={10} />);
    expect(screen.getByRole("progressbar").hasAttribute("style")).toBe(false);
  });
});

describe("ProgressBar names and text", () => {
  it("names the bar by its label, or Progress without one", () => {
    const { unmount } = render(<ProgressBar label="Saving" value={30} />);
    expect(screen.getByRole("progressbar").getAttribute("aria-label")).toBe("Saving");
    unmount();
    render(<ProgressBar value={30} />);
    expect(screen.getByRole("progressbar").getAttribute("aria-label")).toBe("Progress");
  });

  it("speaks a text valueDisplay as it is shown", () => {
    render(<ProgressBar label="Steps" value={3} max={5} valueDisplay="3 of 5 done" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe("3 of 5 done");
  });

  it("shows no value text when there is no label, valueDisplay or percentage", () => {
    const { container } = render(<ProgressBar value={30} />);
    expect(container.textContent).toBe("");
  });
});

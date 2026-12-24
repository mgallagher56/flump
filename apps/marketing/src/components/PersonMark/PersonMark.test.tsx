import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PersonMark } from "./PersonMark";

describe("PersonMark", () => {
  it("shows the initial in the person's tone, hidden as the name is always beside it", () => {
    const { container } = render(<PersonMark name="Chloe" tone="sage" />);
    const mark = container.firstElementChild;
    expect(mark?.textContent).toBe("C");
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(mark?.className).toContain("c_chart.series2");
  });
});

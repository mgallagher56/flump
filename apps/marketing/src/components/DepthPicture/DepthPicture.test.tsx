import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { DepthPicture } from "./DepthPicture";

describe("DepthPicture", () => {
  it.each([
    ["tax-years", "rect", 8],
    ["retirement", "path", 1],
    ["overpayment", "path", 2],
    ["joint-share", "[data-split-part]", 2],
  ] as const)("draws %s, hidden from a screen reader", (kind, mark, count) => {
    const { container } = render(<DepthPicture kind={kind} />);
    const picture = container.querySelector(`[data-depth-picture="${kind}"]`);
    expect(picture?.getAttribute("aria-hidden")).toBe("true");
    expect(picture?.querySelectorAll(mark)).toHaveLength(count);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("names both holders of a joint account", () => {
    render(<DepthPicture kind="joint-share" />);
    expect(screen.getAllByText("50%")).toHaveLength(2);
    expect(screen.getByText("You")).toBeDefined();
    expect(screen.getByText("Other person")).toBeDefined();
  });
});

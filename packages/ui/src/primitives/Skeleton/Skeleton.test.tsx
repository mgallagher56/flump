import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { Skeleton } from "./Skeleton";
import { skeletonLastLine, skeletonRecipe } from "./Skeleton.styles";

describe("Skeleton", () => {
  it.each(["text", "line", "block", "circle"] as const)("renders %s as aria-hidden", (shape) => {
    const { container } = render(<Skeleton shape={shape} />);
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders the requested number of text lines", () => {
    const { container } = render(<Skeleton lines={3} />);
    expect(container.firstElementChild?.children).toHaveLength(3);
  });

  it("adds a visually hidden label only when asked", () => {
    const { rerender } = render(<Skeleton shape="block" />);
    expect(screen.queryByText("Loading")).toBeNull();
    rerender(<Skeleton shape="block" label="Loading" />);
    expect(screen.getByText("Loading")).toBeTruthy();
  });

  it("draws the last of several lines shorter, and only the last", () => {
    const { container } = render(<Skeleton lines={3} />);
    const lines = [...(container.firstElementChild?.children ?? [])];
    expect(lines.map((line) => line.classList.contains(skeletonLastLine()))).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("draws one line alone, at full width", () => {
    const { container } = render(<Skeleton />);
    expect(container.firstElementChild?.children).toHaveLength(0);
    expect(container.firstElementChild?.className).toBe(skeletonRecipe({ shape: "text" }));
  });

  it("draws a block as one shape in its size, whatever number of lines is asked for", () => {
    const { container } = render(<Skeleton lines={3} shape="block" size="lg" />);
    expect(container.firstElementChild?.children).toHaveLength(0);
    expect(container.firstElementChild?.className).toBe(
      skeletonRecipe({ shape: "block", size: "lg" }),
    );
  });

  it("adds nothing for a screen reader without a label", () => {
    const { container } = render(<Skeleton shape="block" />);
    expect(container.children).toHaveLength(1);
  });
});

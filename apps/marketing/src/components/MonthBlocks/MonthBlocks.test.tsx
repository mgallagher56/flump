import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MonthBlocks } from "./MonthBlocks";
import { block } from "./MonthBlocks.styles";

const draw = (props: { months: number; of?: number }) => {
  const { container } = render(<MonthBlocks {...props} />);
  return {
    words: container.querySelector("p")?.textContent,
    drawn: [...container.querySelectorAll("[data-month]")].map((b) => b.getAttribute("data-month")),
    container,
  };
};

describe("MonthBlocks", () => {
  it("fills a block for each month covered and outlines the rest of six", () => {
    const { words, drawn, container } = draw({ months: 3 });
    expect(words).toBe("3 months");
    expect(drawn).toEqual(["covered", "covered", "covered", "open", "open", "open"]);
    const classes = [...container.querySelectorAll("[data-month]")].map((b) => b.className);
    expect(classes[2]).toBe(block({ covered: true }));
    expect(classes[3]).toBe(block({ covered: false }));
    expect(block({ covered: true })).not.toBe(block({ covered: false }));
  });

  it("hides the blocks from a screen reader, which has the words", () => {
    const { container } = draw({ months: 3 });
    expect(
      container.querySelector("[data-month]")?.parentElement?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("says one month, and draws every month covered past the end of the scale", () => {
    expect(draw({ months: 1, of: 2 })).toMatchObject({
      words: "1 month",
      drawn: ["covered", "open"],
    });
    expect(draw({ months: 3, of: 2 }).drawn).toEqual(["covered", "covered", "covered"]);
  });
});

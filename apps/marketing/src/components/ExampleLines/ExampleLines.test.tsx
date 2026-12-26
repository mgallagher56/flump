import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ExampleLines } from "./ExampleLines";
import { lines, swatch } from "./ExampleLines.styles";

const ROWS = [
  { id: "taxi", label: "Taxi", note: "Not sent yet", value: "£30.00" },
  { id: "dinner", label: "Dinner", value: "£90.00" },
];

describe("ExampleLines", () => {
  it("pairs each label, and its note, with its figure", () => {
    render(<ExampleLines rows={ROWS} />);
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual([
      "TaxiNot sent yet",
      "Dinner",
    ]);
    expect(screen.getAllByRole("definition").map((d) => d.textContent)).toEqual([
      "£30.00",
      "£90.00",
    ]);
  });

  it("writes a line's tag beside its label, apart from it when read aloud", () => {
    render(<ExampleLines rows={[{ id: "rent", label: "Rent", tag: "Joint", value: "£475" }]} />);
    expect(screen.getByRole("term").textContent).toBe("Rent Joint");
    expect(screen.getByText("Joint")).toBeInstanceOf(HTMLSpanElement);
  });

  it("draws a pale part's swatch pale", () => {
    const { container } = render(
      <ExampleLines
        rows={[
          { id: "you", label: "You", swatch: "teal", value: "£1" },
          { id: "other", label: "Other person", swatch: "slate", faint: true, value: "£1" },
        ]}
      />,
    );
    const pale = Array.from(container.querySelectorAll("dt [aria-hidden]"), (el) =>
      el.className.startsWith(swatch({ faint: true })),
    );
    expect(pale).toEqual([false, true]);
  });

  it("rules off the first line only when it follows a picture", () => {
    const { container, rerender } = render(<ExampleLines rows={ROWS} />);
    expect(container.querySelector("dl")?.className).toBe(lines({ ruleAbove: false }));
    rerender(<ExampleLines rows={ROWS} ruleAbove />);
    expect(container.querySelector("dl")?.className).toBe(lines({ ruleAbove: true }));
    expect(lines({ ruleAbove: true })).not.toBe(lines({ ruleAbove: false }));
  });
});

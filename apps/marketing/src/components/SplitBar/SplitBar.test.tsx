import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { formatGbp } from "../../utils/pounds";
import { SplitBar } from "./SplitBar";
import type { SplitPart } from "./SplitBar";
import { mark } from "./SplitBar.styles";

const PARTS: ReadonlyArray<SplitPart> = [
  { id: "asha", name: "Asha", amount: 180, tone: "teal", mark: "A" },
  { id: "ben", name: "Ben", amount: 90, tone: "sky", mark: "B" },
  { id: "chloe", name: "Chloe", amount: 90, tone: "sage" },
];

const places = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-split-part]")].map((part) => [
    part.getAttribute("x"),
    part.getAttribute("width"),
  ]);

/** The class of each mark drawn on a bar of these parts. */
const markClasses = (parts: ReadonlyArray<SplitPart>) => {
  const { container, unmount } = render(<SplitBar label="Costs" parts={parts} />);
  const classes = [...container.querySelectorAll("text")].map((t) => t.getAttribute("class"));
  unmount();
  return classes;
};

describe("SplitBar", () => {
  it("draws each part as wide as its share, with a gap of 1 between them", () => {
    const { container } = render(<SplitBar label="Apartment" parts={PARTS} />);
    // Two gaps leave 98 of 100. 180 of 360 is 49; 90 of 360 is 24.5 each.
    // Starts: 0, then 49 + 1 = 50, then 50 + 24.5 + 1 = 75.5.
    expect(places(container)).toEqual([
      ["0.00%", "49.00%"],
      ["50.00%", "24.50%"],
      ["75.50%", "24.50%"],
    ]);
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual(["A", "B"]);
  });

  it("says every name and amount in its own label when it has no list", () => {
    render(<SplitBar format={formatGbp} label="Apartment" parts={PARTS} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Apartment: Asha £180, Ben £90, Chloe £90",
    );
    expect(screen.queryByRole("term")).toBeNull();
  });

  it("lists every part under the bar instead, and hides the bar, when asked", () => {
    const { container } = render(<SplitBar label="Apartment" list parts={PARTS} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual(["Asha", "Ben", "Chloe"]);
    expect(screen.getAllByRole("definition").map((d) => d.textContent)).toEqual([
      "£180.00",
      "£90.00",
      "£90.00",
    ]);
  });

  it.each(["sky", "sage"] as const)(
    "draws words large once any sit on %s, too pale for small words",
    (tone) => {
      const teal: SplitPart = {
        id: "a",
        name: "Housing",
        amount: 2,
        tone: "teal",
        mark: "Housing",
      };
      const pale: SplitPart = { id: "b", name: "Food", amount: 1, tone, mark: "Food" };
      expect(markClasses([teal])).toEqual([mark({ size: "small" })]);
      expect(markClasses([teal, { ...pale, mark: undefined }])).toEqual([mark({ size: "small" })]);
      expect(markClasses([teal, pale])).toEqual([mark({ size: "large" }), mark({ size: "large" })]);
      expect(mark({ size: "large" })).not.toBe(mark({ size: "small" }));
    },
  );

  it("keys only the parts that ask for it, hidden as the bar's label says them", () => {
    const { container, rerender } = render(<SplitBar label="Apartment" parts={PARTS} />);
    expect(container.querySelector("p")).toBeNull();
    rerender(
      <SplitBar
        label="Apartment"
        parts={PARTS.map((part) =>
          part.id === "chloe" ? { ...part, keyLabel: "Chloe, £90" } : part,
        )}
      />,
    );
    expect(container.querySelector("p")?.textContent).toBe("Chloe, £90");
    expect(container.querySelector("p")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves the rest of the whole empty when the parts come to less", () => {
    const { container } = render(
      <SplitBar
        format={formatGbp}
        label="Income"
        of={{ name: "Target", amount: 400 }}
        parts={[{ id: "a", name: "Pension", amount: 300, tone: "teal" }]}
      />,
    );
    // 300 of 400 is 75%.
    expect(places(container)).toEqual([["0.00%", "75.00%"]]);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Income: Pension £300. Target £400",
    );
  });

  it("never draws parts past the end when they come to more than the whole", () => {
    const { container } = render(
      <SplitBar
        label="Income"
        of={{ name: "Target", amount: 200 }}
        parts={[{ id: "a", name: "Pension", amount: 300, tone: "teal" }]}
      />,
    );
    expect(places(container)).toEqual([["0.00%", "100.00%"]]);
  });

  it("writes on a pale part in the page's own ink", () => {
    const part: SplitPart = { id: "a", name: "Other", amount: 1, tone: "slate", mark: "£1" };
    expect(markClasses([{ ...part, faint: true }])).toEqual([mark({ size: "large", faint: true })]);
    expect(mark({ size: "large", faint: true })).not.toBe(mark({ size: "large" }));
  });

  it("draws nothing of a split of nothing, not a broken width", () => {
    const { container } = render(
      <SplitBar label="Nothing" parts={[{ id: "a", name: "Asha", amount: 0, tone: "teal" }]} />,
    );
    expect(places(container)).toEqual([["0.00%", "0.00%"]]);
  });
});

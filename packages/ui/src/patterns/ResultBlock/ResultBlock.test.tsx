import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { ResultBlock } from "./ResultBlock";

describe("ResultBlock", () => {
  it("is a group named by its label, with the lead-in before the figure", () => {
    render(
      <ResultBlock
        figure="1.5 months"
        label="Breathing room"
        leadIn="About"
        note="How long your savings would cover the essentials."
      />,
    );
    const group = screen.getByRole("group", { name: "Breathing room" });
    expect(group.textContent).toContain("About 1.5 months");
    expect(screen.getByText("How long your savings would cover the essentials.")).toBeDefined();
  });

  it("sets the figure in numeric.result with tabular numerals on a plain card", () => {
    const { container } = render(<ResultBlock figure="£388,000" label="Pot at 67" />);
    const figure = domAs(container.querySelector('[data-slot="figure"]'), HTMLElement);
    expect(figure.className).toContain("numeric.result");
    const root = screen.getByRole("group");
    expect(root.className).toContain("surface.card");
    expect(root.className).not.toContain("surface.hero");
    expect(root.className).not.toContain("tint");
    expect(root.className).not.toContain("accent");
  });

  it("puts an explain info button titled with the label in the top right corner", () => {
    render(
      <ResultBlock
        explain="How long your savings would cover the essentials."
        figure="1.5 months"
        label="Breathing room"
      />,
    );
    const button = screen.getByRole("button", { name: "About Breathing room" });
    const corner = domAs(button.parentElement, HTMLElement);
    // The corner pushes itself to the row's end, after the label.
    expect(corner.className).toContain("ms_auto");
    expect(corner.previousElementSibling?.textContent).toBe("Breathing room");
  });

  it("draws no explain button while the label is hidden", () => {
    render(<ResultBlock explain="Why" figure="1.5 months" hideLabel label="Breathing room" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows one supporting row as a term and its value", () => {
    render(
      <ResultBlock
        figure="1.5 months"
        label="Breathing room"
        row={{ label: "Money to draw on", value: "£4,200" }}
      />,
    );
    expect(screen.getByRole("term").textContent).toBe("Money to draw on");
    expect(screen.getByRole("definition").textContent).toBe("£4,200");
  });

  it("shows two supporting rows in order, each a term and its value", () => {
    render(
      <ResultBlock
        figure="1.5 months"
        label="Breathing room"
        row={[
          { label: "Money to draw on", value: "£4,200" },
          { id: "spend", label: "Essential spending a month", value: "£2,800" },
        ]}
      />,
    );
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual([
      "Money to draw on",
      "Essential spending a month",
    ]);
    expect(screen.getAllByRole("definition").map((d) => d.textContent)).toEqual([
      "£4,200",
      "£2,800",
    ]);
    expect(screen.getByTestId("spend").tagName).toBe("DL");
  });

  it("shows the prompt, never a zero, when the figure is not known", () => {
    const { container, rerender } = render(<ResultBlock figure={null} label="Breathing room" />);
    expect(container.querySelector('[data-slot="figure"]')).toBeNull();
    expect(container.querySelector('[data-slot="empty"]')?.textContent).toBe("Not set");
    expect(screen.getByRole("group").dataset.known).toBe("false");
    rerender(
      <ResultBlock
        emptyPrompt="Add your essential spending"
        figure={null}
        label="Breathing room"
      />,
    );
    expect(screen.getByText("Add your essential spending")).toBeDefined();
  });

  it("pairs id and data-testid and renders the label addon", () => {
    render(
      <ResultBlock
        figure="1.5 months"
        id="breathing-room-result"
        label="Breathing room"
        labelAddon={<button type="button">About breathing room</button>}
      />,
    );
    expect(screen.getByTestId("breathing-room-result").id).toBe("breathing-room-result");
    expect(screen.getByRole("button", { name: "About breathing room" })).toBeDefined();
  });

  it("can hide the label and still be named by it", () => {
    render(<ResultBlock figure="1.5 months" hideLabel label="Breathing room" leadIn="About" />);
    const group = screen.getByRole("group", { name: "Breathing room" });
    expect(group.querySelector('[class*="label.md"]')).toBeNull();
  });
});

describe("ResultBlock with no figure", () => {
  it("treats null, undefined and false as no figure yet", () => {
    for (const figure of [null, undefined, false]) {
      const { unmount } = render(<ResultBlock figure={figure} id="rb" label="Breathing room" />);
      expect(screen.getByTestId("rb").getAttribute("data-known")).toBe("false");
      unmount();
    }
  });
});

describe("ResultBlock when its figure changes", () => {
  it("fades from the old result to the new one", () => {
    const animations = fakeAnimations();
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    const { rerender } = render(<ResultBlock figure="£388,000" label="Pot at 67" />);
    clock.mockReturnValue(3000);
    rerender(<ResultBlock figure="£402,000" label="Pot at 67" />);
    expect(screen.getByText("£402,000")).toBeDefined();
    expect(animations.played).toHaveLength(2);
    clock.mockRestore();
    animations.restore();
  });
});

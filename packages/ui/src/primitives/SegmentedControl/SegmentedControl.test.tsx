import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { SegmentedControl } from "./SegmentedControl";

const options = [
  { value: "typed", label: "Typed figure" },
  { value: "budget", label: "From budget lines" },
  { value: "later", label: "Later", disabled: true },
] as const;

const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });

describe("SegmentedControl", () => {
  it("is a named group of native radios sharing one name, not toggle buttons", () => {
    render(<SegmentedControl legend="Yearly target" options={options} value="typed" />);
    expect(screen.getByRole("group", { name: "Yearly target" }).tagName).toBe("FIELDSET");
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(screen.queryByRole("button")).toBeNull();
    expect(radios.every((r) => !r.hasAttribute("aria-pressed"))).toBe(true);
  });

  it("checks only the controlled value and reports a new pick without moving on its own", () => {
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        legend="Yearly target"
        onValueChange={onValueChange}
        options={options}
        value="typed"
      />,
    );
    expect(radio("Typed figure").checked).toBe(true);
    expect(radio("From budget lines").checked).toBe(false);
    fireEvent.click(radio("From budget lines"));
    expect(onValueChange).toHaveBeenCalledWith("budget");
    // Controlled: the parent decides, so the checked radio stays put until the value changes.
    expect(radio("Typed figure").checked).toBe(true);
  });

  it("shows no pick for a null value, and stays controlled", () => {
    render(<SegmentedControl legend="Yearly target" options={options} value={null} />);
    expect(screen.getAllByRole<HTMLInputElement>("radio").some((r) => r.checked)).toBe(false);
    fireEvent.click(radio("From budget lines"));
    expect(radio("From budget lines").checked).toBe(false);
  });

  it("moves its own pick when uncontrolled", () => {
    render(<SegmentedControl defaultValue="typed" legend="Yearly target" options={options} />);
    fireEvent.click(radio("From budget lines"));
    expect(radio("From budget lines").checked).toBe(true);
    expect(radio("Typed figure").checked).toBe(false);
  });

  it("disables one option or the whole group", () => {
    const { rerender } = render(
      <SegmentedControl legend="Yearly target" options={options} value="typed" />,
    );
    expect(radio("Later").disabled).toBe(true);
    expect(radio("Typed figure").disabled).toBe(false);
    rerender(<SegmentedControl disabled legend="Yearly target" options={options} value="typed" />);
    expect(screen.getByRole<HTMLFieldSetElement>("group").disabled).toBe(true);
  });

  it("keeps a hidden legend as the group's name", () => {
    render(
      <SegmentedControl hideLegend legend="Rent in retirement" options={options} value="typed" />,
    );
    const legend = screen.getByText("Rent in retirement");
    expect(legend.tagName).toBe("LEGEND");
    expect(legend.className).toContain("pos_absolute");
    expect(screen.getByRole("group", { name: "Rent in retirement" })).toBeTruthy();
  });
});

describe("SegmentedControl marker", () => {
  it("slides from the segment that was chosen to the next one", () => {
    const animations = fakeAnimations();
    const box = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 80, 32));
    const { rerender } = render(
      <SegmentedControl legend="Yearly target" options={options} value="typed" />,
    );
    rerender(<SegmentedControl legend="Yearly target" options={options} value="budget" />);
    expect(animations.played).toHaveLength(1);
    expect(animations.played[0]?.element.contains(radio("From budget lines"))).toBe(true);
    expect(animations.played[0]?.options.pseudoElement).toBe("::before");
    box.mockRestore();
    animations.restore();
  });
});

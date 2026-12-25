import { ownColourValues } from "@flump/tokens/own-colour";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ColourPicker } from "./ColourPicker";

const labels = {
  hue: "Colour",
  strength: "Strength",
  sample: "Samples",
  light: "Light",
  dark: "Dark",
  button: "Button",
};

const show = () => {
  const onChange = vi.fn();
  render(
    <ColourPicker
      colour="#7dbbdc"
      hueText={(hue) => `hue ${hue}`}
      labels={labels}
      onChange={onChange}
      point={{ hue: 232, strength: 0.5 }}
    />,
  );
  return onChange;
};
const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });

/** The wheel as a 200px circle at the corner of the page, which can hold a pointer. */
function wheel(): HTMLElement {
  const element = screen.getByTestId("colour-wheel");
  let held = false;
  element.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200);
  element.setPointerCapture = () => {
    held = true;
  };
  element.hasPointerCapture = () => held;
  return element;
}

describe("<ColourPicker />", () => {
  it.each([
    [
      { clientX: 100, clientY: 50 },
      { hue: 0, strength: 0.5 },
    ],
    [
      { clientX: 150, clientY: 100 },
      { hue: 90, strength: 0.5 },
    ],
    [
      { clientX: 100, clientY: 200 },
      { hue: 180, strength: 1 },
    ],
    [
      { clientX: 25, clientY: 100 },
      { hue: 270, strength: 0.75 },
    ],
  ])("picks the colour under a press at %o", (at, point) => {
    const onChange = show();
    fireEvent.pointerDown(wheel(), { ...at, pointerId: 1 });
    expect(onChange).toHaveBeenCalledWith(point);
  });

  it("leaves a right press alone", () => {
    const onChange = show();
    fireEvent.pointerDown(wheel(), { clientX: 100, clientY: 50, button: 2, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("follows a pointer only while it is held, and stops at the rim", () => {
    const onChange = show();
    const field = wheel();
    fireEvent.pointerMove(field, { clientX: 100, clientY: 190, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(field, { clientX: 150, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(field, { clientX: 100, clientY: 400, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith({ hue: 180, strength: 1 });
  });

  it("has a slider for each direction, which moves that one alone", () => {
    const onChange = show();
    expect(slider("Colour").getAttribute("aria-valuetext")).toBe("hue 232");
    expect(slider("Strength").getAttribute("aria-valuetext")).toBe("50%");
    fireEvent.change(slider("Colour"), { target: { value: "325" } });
    expect(onChange).toHaveBeenLastCalledWith({ hue: 325, strength: 0.5 });
    fireEvent.change(slider("Strength"), { target: { value: "40" } });
    expect(onChange).toHaveBeenLastCalledWith({ hue: 232, strength: 0.4 });
  });

  it("shows the app's own shades of the colour in light and dark", () => {
    show();
    const { light, dark } = ownColourValues("#7dbbdc");
    const heroes = [...screen.getByRole("figure", { name: "Samples" }).children].map((sample) =>
      sample instanceof HTMLElement ? sample.style.getPropertyValue("--colors-surface-hero") : "",
    );
    expect(heroes).toEqual([light.hero, dark.hero]);
  });
});

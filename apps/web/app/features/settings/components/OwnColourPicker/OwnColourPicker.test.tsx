import { wheelColour } from "@flump/tokens/own-colour";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { OwnColourPicker } from "./OwnColourPicker";
import type { OwnColourPickerProps } from "./OwnColourPicker";

const show = (props: Partial<OwnColourPickerProps> = {}) => {
  const onSave = vi.fn();
  render(
    <OwnColourPicker
      onSave={onSave}
      colour="sky"
      saving={false}
      start={props.colour ?? "sky"}
      {...props}
    />,
  );
  return onSave;
};
const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Use this colour" });

describe("<OwnColourPicker />", () => {
  it("opens on the colour the app shows and saves it unchanged", async () => {
    const onSave = show();
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith("#7dbbdc");
  });

  it("saves the colour the wheel was moved to", async () => {
    const onSave = show();
    fireEvent.change(slider("Colour"), { target: { value: "90" } });
    fireEvent.change(slider("Strength"), { target: { value: "50" } });
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(wheelColour({ hue: 90, strength: 0.5 }));
  });

  it("names the colour for a screen reader", () => {
    show();
    fireEvent.change(slider("Colour"), { target: { value: "325" } });
    expect(slider("Colour").getAttribute("aria-valuetext")).toBe("Pink, 325");
    fireEvent.change(slider("Strength"), { target: { value: "40" } });
    expect(slider("Strength").getAttribute("aria-valuetext")).toBe("40%");
  });

  it("has nothing to save for the colour the app already shows", () => {
    show({ colour: "#d5a0d8" });
    expect(save().disabled).toBe(true);
    fireEvent.change(slider("Colour"), { target: { value: "90" } });
    expect(save().disabled).toBe(false);
  });

  it("opens where it is told to, which may not be the colour the app shows", async () => {
    const onSave = show({ start: "#d5a0d8" });
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith("#d5a0d8");
  });

  it("says a save worked on the button pressed, which keeps the keyboard's place", async () => {
    const props = { onSave: vi.fn(), saving: false, start: "sky" } as const;
    const { rerender } = render(<OwnColourPicker colour="sky" {...props} />);
    await userEvent.click(save());
    rerender(<OwnColourPicker colour="#7dbbdc" {...props} />);
    expect(document.activeElement).toBe(save());
    expect(save().disabled).toBe(false);
    expect(save().textContent).toContain("Saved");
  });
});

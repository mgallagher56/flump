import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { DecimalInput } from "./DecimalInput";

const setup = (props: Partial<Parameters<typeof DecimalInput>[0]> = {}) => {
  const onValueChange = vi.fn();
  render(
    <DecimalInput
      aria-label="Usual hours a week"
      onValueChange={onValueChange}
      suffix="hours"
      value={null}
      {...props}
    />,
  );
  return { onValueChange, input: screen.getByLabelText<HTMLInputElement>("Usual hours a week") };
};

describe("DecimalInput", () => {
  it("takes a decimal and reports the number", () => {
    const { onValueChange, input } = setup();
    expect(input.getAttribute("inputmode")).toBe("decimal");
    fireEvent.change(input, { target: { value: "37.5" } });
    expect(onValueChange).toHaveBeenLastCalledWith(37.5);
  });

  it("refuses a percent sign or a currency symbol", () => {
    const { onValueChange, input } = setup();
    fireEvent.change(input, { target: { value: "37%" } });
    fireEvent.change(input, { target: { value: "£37" } });
    expect(onValueChange).not.toHaveBeenCalled();
    expect(input.value).toBe("");
  });

  it("shows the unit after the figure", () => {
    setup({ value: 30 });
    expect(screen.getByText("hours")).toBeDefined();
  });

  it("holds the figure inside its bounds when focus leaves", () => {
    const { onValueChange, input } = setup({ max: 168, min: 0 });
    fireEvent.change(input, { target: { value: "200" } });
    fireEvent.blur(input);
    expect(onValueChange).toHaveBeenLastCalledWith(168);
  });

  it("is null when emptied, never 0", () => {
    const { onValueChange, input } = setup({ value: 30 });
    fireEvent.change(input, { target: { value: "" } });
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });
});

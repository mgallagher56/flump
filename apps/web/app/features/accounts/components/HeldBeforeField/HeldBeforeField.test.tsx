import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { HeldBeforeField } from "./HeldBeforeField";

describe("<HeldBeforeField />", () => {
  test("asks about this month, says what off is for, and reports a change", () => {
    const onChange = vi.fn();
    render(<HeldBeforeField checked type="Saving" onChange={onChange} />);
    const control = screen.getByRole<HTMLInputElement>("switch", {
      name: "I already had this money before this month",
    });
    expect(control.checked).toBe(true);
    expect(screen.getByText(/Turn this off if the money is new, such as a bonus/)).toBeDefined();
    fireEvent.click(control);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  test.each([
    ["Credit Card", "I already owed this before I added it"],
    ["Property", "I already owned this before I added it"],
    ["Owed", "I was already owed this before I added it"],
  ])("a saved %s asks about when it was added", (type, label) => {
    render(<HeldBeforeField checked editing type={type} onChange={vi.fn()} />);
    expect(screen.getByRole("switch", { name: label })).toBeDefined();
  });
});

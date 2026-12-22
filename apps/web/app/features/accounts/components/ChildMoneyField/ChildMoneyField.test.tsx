import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { ChildMoneyField } from "./ChildMoneyField";

const control = () =>
  screen.getByRole<HTMLInputElement>("switch", { name: "This is a child's money" });

describe("<ChildMoneyField />", () => {
  test("says what the mark does and reports a change", () => {
    const onChange = vi.fn();
    render(<ChildMoneyField checked={false} fixedOn={false} onChange={onChange} />);
    expect(control().checked).toBe(false);
    expect(screen.getByText(/leave it out of your net worth and savings totals/)).toBeDefined();
    fireEvent.click(control());
    expect(onChange).toHaveBeenCalledWith(true);
  });

  test("is on and cannot be turned off for a Junior ISA, whatever the switch was set to", () => {
    render(<ChildMoneyField checked={false} fixedOn onChange={vi.fn()} />);
    expect(control().checked).toBe(true);
    expect(control().disabled).toBe(true);
    expect(screen.getByText(/A Junior ISA belongs to the child/)).toBeDefined();
  });
});

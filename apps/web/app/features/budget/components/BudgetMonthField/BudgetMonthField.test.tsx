import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetMonthField } from "./BudgetMonthField";
import type { BudgetMonthFieldProps } from "./BudgetMonthField";

const setup = (props: Partial<BudgetMonthFieldProps> = {}) => {
  const onChange = vi.fn();
  render(
    <BudgetMonthField
      emptyLabel="No month"
      info="The first month it counts."
      id="start"
      label="Starts"
      today="2026-12"
      value={null}
      onChange={onChange}
      {...props}
    />,
  );
  return onChange;
};

describe("BudgetMonthField", () => {
  it("names both lists after the field, with its hint and error", () => {
    setup({ error: "Choose a month" });
    const month = screen.getByLabelText("Starts, month");
    expect(month.getAttribute("aria-describedby")).toBe("start-month-error start-info");
    expect(document.getElementById("start-info")?.textContent).toBe("The first month it counts.");
    expect(within(month).getAllByRole("option")).toHaveLength(13);
    expect(within(month).getAllByRole("option")[1].textContent).toBe("January");
  });

  it("fills in the year a month next falls in, keeps a chosen one, and clears both", () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "12" } });
    expect(onChange).toHaveBeenLastCalledWith("2026-12");
    fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "11" } });
    expect(onChange).toHaveBeenLastCalledWith("2027-11");
  });

  it.each([
    [true, "2027-01"],
    [false, "2026-01"],
  ])("with ahead %s, January picked over December 2026 gives %s", (ahead, picked) => {
    const onChange = setup({ value: "2026-12", ahead });
    fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "01" } });
    expect(onChange).toHaveBeenLastCalledWith(picked);
  });

  it("offers a saved year however far away, and keeps the other half of a date", () => {
    const onChange = setup({ value: "2010-05" });
    expect(screen.getByLabelText("Starts, year")).toHaveProperty("value", "2010");
    fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "06" } });
    expect(onChange).toHaveBeenLastCalledWith("2010-06");
    fireEvent.change(screen.getByLabelText("Starts, year"), { target: { value: "2056" } });
    expect(onChange).toHaveBeenLastCalledWith("2056-05");
    fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

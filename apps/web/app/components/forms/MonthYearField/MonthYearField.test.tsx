import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MonthYearField } from "./MonthYearField";

const setup = (value: string | null) => {
  const onChange = vi.fn();
  render(
    <MonthYearField
      emptyLabel="Choose a month"
      id="began"
      label="Paid from"
      pick={(month) => `2025-${month}`}
      value={value}
      years={["2026", "2025", "2024"]}
      onChange={onChange}
    />,
  );
  return {
    onChange,
    month: screen.getByLabelText("Paid from, month"),
    year: screen.getByLabelText<HTMLSelectElement>("Paid from, year"),
  };
};

describe("<MonthYearField />", () => {
  it("gives a picked month the year its page chooses", () => {
    const { onChange, month, year } = setup(null);
    expect(year.disabled).toBe(true);
    fireEvent.change(month, { target: { value: "03" } });
    expect(onChange).toHaveBeenCalledWith("2025-03");
  });

  it("keeps the month when the year changes", () => {
    const { onChange, year } = setup("2025-03");
    fireEvent.change(year, { target: { value: "2024" } });
    expect(onChange).toHaveBeenCalledWith("2024-03");
  });

  it("clears both when the month is cleared", () => {
    const { onChange, month } = setup("2025-03");
    fireEvent.change(month, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

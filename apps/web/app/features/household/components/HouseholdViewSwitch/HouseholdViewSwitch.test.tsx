import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { HouseholdViewSwitch } from "./HouseholdViewSwitch";

describe("<HouseholdViewSwitch />", () => {
  it("renders only Me and Household tabs, with no view of the other person alone", () => {
    render(<HouseholdViewSwitch value="me" onChange={vi.fn()} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Me", "Household"]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(tabs[1]?.getAttribute("aria-selected")).toBe("false");
  });

  it("says the Household view is opening only while it is", () => {
    const { rerender } = render(
      <HouseholdViewSwitch opening value="household" onChange={vi.fn()} />,
    );
    const said = screen.getByText("Opening the household view");
    expect(said.getAttribute("aria-live")).toBe("polite");
    rerender(<HouseholdViewSwitch value="household" onChange={vi.fn()} />);
    expect(said.textContent).toBe("");
  });

  it("calls onChange when switching between Me and Household", () => {
    const onChange = vi.fn();
    render(<HouseholdViewSwitch value="me" onChange={onChange} />);
    // Radix Tabs triggers onValueChange on pointer/mouse down or keyboard
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Household" }));
    expect(onChange).toHaveBeenCalledWith("household");
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { LazyHouseholdViewSwitch } from "./LazyHouseholdViewSwitch";

// A mock's factory runs once, so what it exports decides whether the file came.
const connection = vi.hoisted(() => ({ offline: false }));
vi.mock("../HouseholdViewSwitch/HouseholdViewSwitch", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../HouseholdViewSwitch/HouseholdViewSwitch")>();
  return {
    get HouseholdViewSwitch() {
      if (connection.offline) {
        throw new Error("offline");
      }
      return actual.HouseholdViewSwitch;
    },
  };
});

describe("<LazyHouseholdViewSwitch />", () => {
  it("holds the switch's place, then shows it and passes a change on", async () => {
    const onChange = vi.fn();
    render(<LazyHouseholdViewSwitch value="me" onChange={onChange} />);
    expect(screen.getByTestId("household-switch-place")).toBeDefined();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Household" }));
    expect(onChange).toHaveBeenCalledWith("household");
    expect(screen.queryByTestId("household-switch-place")).toBeNull();
  });

  it("says so when the switch cannot come, and tries again with the focus kept in its place", async () => {
    connection.offline = true;
    const { container } = render(<LazyHouseholdViewSwitch value="me" onChange={vi.fn()} />);
    const again = await screen.findByRole("button", { name: "Try again" });
    connection.offline = false;
    fireEvent.click(again);
    expect(document.activeElement).toBe(container.firstElementChild);
    expect(await screen.findByRole("tab", { name: "Household" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

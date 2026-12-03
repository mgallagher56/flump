import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { Switch } from "./Switch";

describe("Switch", () => {
  it("exposes role=switch on a real checkbox input", () => {
    render(<Switch label="Monthly summary email" />);
    const sw = screen.getByRole<HTMLInputElement>("switch", { name: "Monthly summary email" });
    expect(sw.tagName).toBe("INPUT");
    expect(sw.type).toBe("checkbox");
  });

  it("reports the on state accessibly", () => {
    render(<Switch defaultChecked label="Alerts" />);
    expect(screen.getByRole("switch", { checked: true })).toBeTruthy();
  });

  it("toggles and calls onChange", () => {
    const onChange = vi.fn();
    render(<Switch label="Alerts" onChange={onChange} />);
    const sw = screen.getByRole<HTMLInputElement>("switch");
    fireEvent.click(sw);
    expect(sw.checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("associates the hint", () => {
    render(<Switch hint="Sent on the first of the month" label="Summary" />);
    expect(
      screen.getByRole("switch", { description: "Sent on the first of the month" }),
    ).toBeTruthy();
  });

  it("keeps the hint outside the label and still describes the switch with it", () => {
    render(<Switch hint="Reminders arrive by email" label="Reminder" />);
    const sw = screen.getByRole("switch", { name: "Reminder" });
    const hint = screen.getByText("Reminders arrive by email");
    expect(hint.closest("label")).toBeNull();
    expect(sw.getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("supports disabled", () => {
    render(<Switch disabled label="Alerts" />);
    expect(screen.getByRole<HTMLInputElement>("switch").disabled).toBe(true);
  });
});

const hintOf = (name: string) => {
  const ref = screen.getByRole("switch", { name }).getAttribute("aria-describedby");
  return document.getElementById(ref ?? "")?.textContent;
};

describe("Switch ids", () => {
  it("gives each switch without an id its own hint", () => {
    render(
      <>
        <Switch hint="First hint" label="One" />
        <Switch hint="Second hint" label="Two" />
      </>,
    );
    expect(hintOf("One")).toBe("First hint");
    expect(hintOf("Two")).toBe("Second hint");
  });
});

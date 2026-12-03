import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { Stepper } from "./Stepper";

const steps = [
  { id: "you", label: "You and income" },
  { id: "home", label: "Housing and outgoings" },
  { id: "save", label: "Savings and debt" },
];

describe("Stepper", () => {
  it("marks only the current step with aria-current=step", () => {
    render(<Stepper current={2} steps={steps} />);
    const list = screen.getByRole("list", { name: "Setup progress" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]?.hasAttribute("aria-current")).toBe(false);
    expect(items[1]?.getAttribute("aria-current")).toBe("step");
    expect(items[2]?.hasAttribute("aria-current")).toBe(false);
  });

  it("states each step in words, not colour alone", () => {
    render(<Stepper current={2} steps={steps} />);
    expect(screen.getByText("Complete")).toBeDefined();
    expect(screen.getByText("Current step")).toBeDefined();
    expect(screen.getByText("Up next")).toBeDefined();
  });

  it("gives screen readers the position of each step", () => {
    render(<Stepper current={1} steps={steps} />);
    expect(screen.getByText("Step 3 of 3:")).toBeDefined();
  });

  it("shows a compact 'Step 2 of 3' summary for phones", () => {
    render(<Stepper current={2} steps={steps} />);
    const summary = screen.getByTestId("stepper-summary");
    expect(within(summary).getByText("Step 2 of 3")).toBeDefined();
    expect(within(summary).getByText("Housing and outgoings")).toBeDefined();
  });

  it("clamps an out-of-range current step and accepts a custom label", () => {
    render(<Stepper current={9} label="Onboarding" steps={steps} />);
    const list = screen.getByRole("list", { name: "Onboarding" });
    expect(within(list).getAllByRole("listitem")[2]?.getAttribute("aria-current")).toBe("step");
  });

  it("fills every progress segment up to the current step, skipped ones too (P56)", () => {
    // Four steps, step 2 and 3 skipped, now on step 4: segments 1 to 4 fill, none stay empty.
    const four = [...steps, { id: "done", label: "Finish" }];
    render(<Stepper current={4} states={{ home: "skipped", save: "skipped" }} steps={four} />);
    const segments = screen.getByTestId("stepper-summary").querySelectorAll("[data-segment-state]");
    expect([...segments].map((s) => s.getAttribute("data-segment-state"))).toEqual([
      "complete",
      "complete",
      "complete",
      "current",
    ]);
  });

  it("leaves segments after the current step empty, even for a step completed earlier", () => {
    render(<Stepper current={1} states={{ save: "complete" }} steps={steps} />);
    const segments = screen.getByTestId("stepper-summary").querySelectorAll("[data-segment-state]");
    expect([...segments].map((s) => s.getAttribute("data-segment-state"))).toEqual([
      "current",
      "upcoming",
      "upcoming",
    ]);
  });

  it("keeps the default states when no overrides are given", () => {
    render(<Stepper current={3} steps={steps} />);
    expect(screen.getAllByText("Complete")).toHaveLength(2);
    expect(screen.queryByText("Skipped")).toBeNull();
  });

  it("applies per-step overrides and never overrides the current step", () => {
    render(
      <Stepper
        current={2}
        states={{ you: "skipped", home: "complete", save: "complete" }}
        steps={steps}
      />,
    );
    const list = screen.getByRole("list", { name: "Setup progress" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]?.getAttribute("data-state")).toBe("skipped");
    expect(within(domAs(items[0], HTMLElement)).getByText("Skipped")).toBeDefined();
    expect(items[1]?.getAttribute("aria-current")).toBe("step");
    expect(within(domAs(items[1], HTMLElement)).getByText("Current step")).toBeDefined();
    expect(items[2]?.getAttribute("data-state")).toBe("complete");
    expect(within(domAs(items[2], HTMLElement)).getByText("Complete")).toBeDefined();
  });

  it("draws a skipped step with a numbered marker, not the complete tick, and its own marker style", () => {
    render(<Stepper current={3} states={{ you: "skipped" }} steps={steps} />);
    const items = within(screen.getByRole("list", { name: "Setup progress" })).getAllByRole(
      "listitem",
    );
    const skippedMarker = items[0]?.querySelector('[aria-hidden="true"]');
    const completeMarker = items[1]?.querySelector('[aria-hidden="true"]');
    expect(skippedMarker?.textContent).toBe("1");
    expect(skippedMarker?.querySelector("svg")).toBeNull();
    expect(completeMarker?.querySelector("svg")).not.toBeNull();
    expect(skippedMarker?.className).not.toBe(completeMarker?.className);
  });

  it("can mark an earlier step upcoming instead of complete", () => {
    render(<Stepper current={3} states={{ home: "upcoming" }} steps={steps} />);
    expect(screen.getAllByText("Complete")).toHaveLength(1);
    expect(screen.getByText("Up next")).toBeDefined();
  });

  it("makes the other steps buttons when onStepSelect is given, so it needs no separate link row", () => {
    const onStepSelect = vi.fn();
    render(<Stepper current={2} onStepSelect={onStepSelect} steps={steps} />);
    const list = screen.getByRole("list", { name: /setup progress/i });
    const buttons = within(list).getAllByRole("button");
    // The current step is not a button: there is nowhere to go.
    expect(buttons).toHaveLength(2);
    fireEvent.click(within(list).getByRole("button", { name: /Step 3 of 3: Savings and debt/ }));
    expect(onStepSelect).toHaveBeenCalledWith(3);
  });

  it("renders no step buttons without onStepSelect", () => {
    render(<Stepper current={2} steps={steps} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

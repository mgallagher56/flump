import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { expectNotSaved, InExample } from "~/testUtils/inExample";
import { BreathingRoomTarget } from "./BreathingRoomTarget";

const basis = {
  liquidCash: 8200,
  monthlyFromSavings: 1615,
  keptIncome: 0,
  coveredByIncome: false,
};
const saves = () => vi.fn<(months: number | null) => Promise<void>>(() => Promise.resolve());
const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Months of essentials" });

/** The target with no breathing room figure to measure it against. */
const withNoFigure = (months: number | null, onSave: () => Promise<void>) => (
  <BreathingRoomTarget basis={null} months={months} onSave={onSave} />
);

describe("BreathingRoomTarget", () => {
  it("shows the amount, the money to draw on and the difference", () => {
    render(<BreathingRoomTarget basis={basis} months={6} onSave={saves()} />);
    // 6 x £1,615 = £9,690; 8,200 / 9,690 = 84%.
    const bar = screen.getByRole("progressbar", { name: "6 months" });
    expect(bar.getAttribute("aria-valuenow")).toBe("84");
    expect(bar.getAttribute("aria-valuetext")).toBe("£8,200 of £9,690");
    expect(screen.getByText("6 months at £1,615 a month of essentials.")).toBeDefined();
    expect(
      screen.getByText("That is £1,490 more than the money you have to draw on now."),
    ).toBeDefined();
  });

  it("opens an empty field: no number is suggested, and saves what is typed", async () => {
    const onSave = saves();
    render(<BreathingRoomTarget basis={basis} months={null} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Set a target" }));
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
    fireEvent.change(field(), { target: { value: "4" } });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save target" }));
    await waitFor(() => expect(screen.getByText("Target saved.")).toBeDefined());
    expect(onSave.mock.calls).toEqual([[4]]);
    expect(document.activeElement?.textContent).toBe("Target saved.");
  });

  it("in an example says nothing is saved, and opens no form", () => {
    render(<BreathingRoomTarget basis={basis} months={null} onSave={saves()} />, {
      wrapper: InExample,
    });
    expectNotSaved(screen.getByRole("button", { name: "Set a target" }));
    expect(screen.queryByRole("textbox", { name: "Months of essentials" })).toBeNull();
  });

  it("asks for a whole number from 1 to 120 and saves nothing for an empty field or 0", () => {
    const onSave = saves();
    render(<BreathingRoomTarget basis={basis} months={null} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Set a target" }));
    for (const value of ["", "0"]) {
      fireEvent.change(field(), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Save target" }));
      expect(screen.getByText("Enter a whole number from 1 to 120.")).toBeDefined();
      expect(field().getAttribute("aria-invalid")).toBe("true");
    }
    expect(onSave).not.toHaveBeenCalled();
  });

  it("changes from the saved number, and Cancel keeps it and returns to the button", () => {
    const onSave = saves();
    render(<BreathingRoomTarget basis={basis} months={6} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Change target" }));
    expect(field().value).toBe("6");
    fireEvent.change(field(), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Change target" }));
  });

  it("removes the target with null", async () => {
    const onSave = saves();
    render(<BreathingRoomTarget basis={basis} months={6} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove target" }));
    await waitFor(() => expect(screen.getByText("Target removed.")).toBeDefined());
    expect(onSave.mock.calls).toEqual([[null]]);
  });

  it("says a target is removed when that leaves nothing to show, and keeps focus there", async () => {
    // As the page does: the saved value is read again before the save resolves.
    const { rerender } = render(withNoFigure(6, () => Promise.resolve()));
    rerender(
      withNoFigure(6, () => {
        rerender(withNoFigure(null, () => Promise.resolve()));
        return Promise.resolve();
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove target" }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Target removed."));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("a failed save says so and keeps the form with what was typed", async () => {
    const onSave = vi.fn(() => Promise.reject(new Error("no")));
    render(<BreathingRoomTarget basis={basis} months={null} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Set a target" }));
    fireEvent.change(field(), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save target" }));
    await waitFor(() =>
      expect(
        screen.getByText("We could not save that change. Nothing has changed. Try again."),
      ).toBeDefined(),
    );
    expect(field().value).toBe("4");
  });

  it("with no breathing room figure offers nothing new, and keeps a saved target with no amount", () => {
    const { container, rerender } = render(
      <BreathingRoomTarget basis={null} months={null} onSave={saves()} />,
    );
    expect(container.textContent).toBe("");
    rerender(<BreathingRoomTarget basis={null} months={6} onSave={saves()} />);
    expect(
      screen.getByText("The amount shows once your budget has essential spending."),
    ).toBeDefined();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("button", { name: "Remove target" })).toBeDefined();
  });
});

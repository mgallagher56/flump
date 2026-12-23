import { SPLIT_BILL, SPLIT_BILL_ENTRY } from "@flump/copy/splitBill";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SplitBillCalculator } from "./SplitBillCalculator";

const outcome = () => screen.getByTestId("split-bill-outcome").textContent ?? "";
const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const type = (label: string, value: string) => {
  const pill = screen.getByLabelText(`${label} input`);
  fireEvent.focus(pill);
  fireEvent.change(pill, { target: { value } });
  fireEvent.blur(pill);
};

const keypad = (label: string) => screen.getByLabelText(`${label} input`).getAttribute("inputmode");

describe("SplitBillCalculator", () => {
  it("opens on an example that comes to £20 each, with no tip", () => {
    render(<SplitBillCalculator />);
    expect(outcome()).toContain("£20.00");
    expect(outcome()).toContain("£80.00 between 4 people, with no tip.");
  });

  it("follows the bill, the tip and the number of people, to the penny", () => {
    render(<SplitBillCalculator />);
    type(SPLIT_BILL.bill, "100.01");
    type(SPLIT_BILL.people, "3");
    // £100.01 between 3: £33.33 each leaves 2p.
    expect(outcome()).toContain("£33.33");
    expect(outcome()).toContain(
      "£100.01 between 3 people, with no tip. 2 people pay £0.01 more, so it adds up.",
    );
    type(SPLIT_BILL.tip, "8.25");
    // 8.25% of £100.01 is £8.25.
    expect(outcome()).toContain("£108.26 between 3 people, with a tip of £8.25.");
  });

  it("moves in pounds on a small bill, and one person at a time", () => {
    render(<SplitBillCalculator />);
    fireEvent.keyDown(slider(SPLIT_BILL.bill), { key: "ArrowRight" });
    expect(outcome()).toContain("£81.00 between 4 people");
    fireEvent.keyDown(slider(SPLIT_BILL.people), { key: "ArrowLeft" });
    expect(outcome()).toContain("£27.00");
  });

  it("shows whole people when part of one is typed", () => {
    render(<SplitBillCalculator />);
    type(SPLIT_BILL.people, "2.6");
    expect(screen.getByLabelText<HTMLInputElement>(`${SPLIT_BILL.people} input`).value).toBe("3");
    expect(outcome()).toContain("£26.66");
  });

  it("reads an empty tip as none, says how many it used for no people, and an empty bill as nothing", () => {
    render(<SplitBillCalculator initialValues={{ tipPercent: 10 }} />);
    type(SPLIT_BILL.tip, "");
    expect(outcome()).toContain("£80.00 between 4 people, with no tip.");
    type(SPLIT_BILL.people, "");
    expect(outcome()).toContain("£80.00 between 2 people, with no tip.");
    type(SPLIT_BILL.bill, "");
    expect(outcome()).toContain("£0.00 between 2 people, with no tip.");
  });

  it("asks phones for a keypad with a point for the bill and the tip", () => {
    render(<SplitBillCalculator />);
    expect(keypad(SPLIT_BILL.bill)).toBe("decimal");
    expect(keypad(SPLIT_BILL.tip)).toBe("decimal");
    expect(keypad(SPLIT_BILL.people)).toBe("numeric");
  });

  it("has no projection notice, as it is a sum", () => {
    render(<SplitBillCalculator />);
    expect(screen.queryByTestId("projection-notice")).toBeNull();
  });

  it("hides its own title and intro when embedded, and any button without words", () => {
    render(<SplitBillCalculator ctaText={null} embedded />);
    expect(screen.queryByText(SPLIT_BILL_ENTRY.title)).toBeNull();
    expect(screen.queryByText(SPLIT_BILL_ENTRY.description)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("hands sign-up nothing that was typed", () => {
    const onSave = vi.fn();
    render(<SplitBillCalculator persistSeed={false} onSaveAndContinue={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));
    expect(onSave).toHaveBeenCalledWith({
      inferredModules: ["budget"],
      timestamp: expect.any(Number),
    });
  });
});

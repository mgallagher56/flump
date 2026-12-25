import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanMoneyField } from "./PlanField";

describe("PlanMoneyField", () => {
  it("shows a problem only for its own field and hands back the amount", async () => {
    const onValue = vi.fn();
    const field = { label: "Rent", value: null, onValue };
    const { rerender } = render(<PlanMoneyField {...field} field="rent" wrong={["deposit"]} />);
    expect(screen.queryByText(PLAN_FORM_PROBLEM.rent)).toBeNull();
    rerender(<PlanMoneyField {...field} field="rent" wrong={["rent"]} />);
    expect(screen.getByText(PLAN_FORM_PROBLEM.rent)).toBeDefined();
    await userEvent.type(screen.getByRole("textbox", { name: "Rent" }), "9");
    expect(onValue).toHaveBeenLastCalledWith(9);
  });

  it("marks a field that can be left empty", () => {
    render(
      <PlanMoneyField
        optional
        field="sale"
        label="Sale"
        value={null}
        wrong={[]}
        onValue={vi.fn()}
      />,
    );
    expect(screen.getByText("(optional)")).toBeDefined();
  });
});

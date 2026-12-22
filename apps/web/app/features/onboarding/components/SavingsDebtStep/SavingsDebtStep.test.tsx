import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StepHarness } from "../../testing";
import { SavingsDebtStep } from "./SavingsDebtStep";

const setup = (onSkip = vi.fn()) =>
  render(
    <StepHarness>
      {({ values, update }) => (
        <SavingsDebtStep
          onBack={vi.fn()}
          onNext={vi.fn()}
          onSkip={onSkip}
          update={update}
          values={values}
        />
      )}
    </StepHarness>,
  );

describe("<SavingsDebtStep />", () => {
  it("starts empty, with a percent field for the pension contribution", () => {
    setup();
    for (const label of [
      /cash and isa savings/i,
      /pension pot/i,
      /pension contribution/i,
      /owed on credit cards and loans/i,
    ]) {
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe("");
    }
  });

  it("tells the person to enter 0 when they do not pay into a pension, and keeps 0 as 0", () => {
    setup();
    const field = screen.getByLabelText(/pension contribution/i) as HTMLInputElement;
    expect(screen.getByText("Enter 0 if you do not pay into one.")).toBeDefined();
    expect(field.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.change(field, { target: { value: "0" } });
    expect(field.value).toBe("0");
  });

  it("keeps a typed 0 debt as 0, distinct from empty", () => {
    setup();
    const debt = screen.getByLabelText(/owed on credit cards and loans/i) as HTMLInputElement;
    fireEvent.change(debt, { target: { value: "0" } });
    expect(debt.value).toBe("0");
  });

  it("calls onSkip", () => {
    const onSkip = vi.fn();
    setup(onSkip);
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
    expect(onSkip).toHaveBeenCalled();
  });
});

describe("<SavingsDebtStep /> outside the UK", () => {
  it("asks about cash savings without naming an ISA", () => {
    render(
      <StepHarness>
        {({ values, update }) => (
          <SavingsDebtStep
            onBack={vi.fn()}
            onNext={vi.fn()}
            onSkip={vi.fn()}
            ukRules={false}
            update={update}
            values={values}
          />
        )}
      </StepHarness>,
    );
    expect(screen.getByLabelText(/^cash savings/i)).toBeDefined();
    expect(screen.queryByText(/ISA/)).toBeNull();
  });
});

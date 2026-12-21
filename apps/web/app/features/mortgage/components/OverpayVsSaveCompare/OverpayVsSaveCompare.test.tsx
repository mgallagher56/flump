import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { OverpayVsSaveCompare as Compare } from "./OverpayVsSaveCompare";
import type { OverpayVsSaveCompareProps } from "./OverpayVsSaveCompare";

const OverpayVsSaveCompare = (
  props: Omit<OverpayVsSaveCompareProps, "onOverpaymentChange"> &
    Partial<Pick<OverpayVsSaveCompareProps, "onOverpaymentChange">>,
) => <Compare onOverpaymentChange={vi.fn()} {...props} />;

/** The years slider waits behind a quiet toggle: open it. */
const openYears = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show the years compared" }));

describe("<OverpayVsSaveCompare />", () => {
  const defaultProps = {
    loanAmount: 250_000,
    interestRate: 5,
    remainingTerm: 25,
    overpayment: 300,
  };

  test("renders comparison header, parameters, and chart", () => {
    const { getByText, getByTestId, getAllByRole, queryByLabelText } = customRender(
      <OverpayVsSaveCompare {...defaultProps} />,
    );

    // At most three inputs in view: the amount, the savings rate and its tax.
    expect(document.body.textContent).not.toMatch(/Assumptions you can change/);
    expect(getAllByRole("slider")).toHaveLength(2);
    expect(queryByLabelText("Years to compare")).toBeNull();
    expect(document.body.textContent).toMatch(
      /overpaying the mortgage gives a total £[\d,.]+ higher/i,
    );
    expect(document.body.textContent).not.toMatch(/verdict|emergency fund|liquid|vs\.|parameters/i);
    expect(getByText("Savings interest rate")).toBeDefined();
    expect(getByText("Tax on your savings interest")).toBeDefined();
    openYears();
    expect(getByText("Years to compare")).toBeDefined();
    // No neutral fact takes a danger or positive tone.
    expect(getByTestId("overpay-compare-net-rate").outerHTML).not.toMatch(/danger|positive/);
    // One outcome: the label names the higher total, and no extra sentence restates it.
    expect(getByText("Overpaying the mortgage gives more over 10 years (estimate)")).toBeDefined();
    // The horizon is said once, in the headline: no lead line repeats it.
    expect(document.body.textContent?.match(/over 10 years/g)).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/gives the higher total/);
  });

  test("allows changing savings rate slider and tax wrapper select", () => {
    const { getByDisplayValue, getByLabelText } = customRender(
      <OverpayVsSaveCompare {...defaultProps} />,
    );

    // Change tax bracket
    const select = document.querySelector("select");
    expect(select).toBeDefined();
    fireEvent.change(select, { target: { value: "higher" } });
    expect(getByDisplayValue("Higher rate (40% tax)")).toBeDefined();

    // Change horizon slider
    openYears();
    const horizon = getByLabelText("Years to compare") as HTMLInputElement;
    fireEvent.change(horizon, { target: { value: "15" } });
    expect(horizon.value).toBe("15");
  });

  test("renders interest-only mortgage variation and when saving beats overpaying", () => {
    const { getByText } = customRender(
      <OverpayVsSaveCompare
        {...defaultProps}
        interestRate={3.0}
        mortgageType="interest-only"
        overpayment={400}
      />,
    );

    expect(document.body.textContent).toMatch(/saving the money gives a total £[\d,.]+ higher/i);
    expect(getByText("Saving the money gives more over 10 years (estimate)")).toBeDefined();
  });

  test("handles zero parameters cleanly, with no pointer to another tab", () => {
    const { container } = customRender(
      <OverpayVsSaveCompare loanAmount={0} interestRate={0} remainingTerm={0} overpayment={0} />,
    );
    expect(container.textContent).not.toMatch(/No overpayment set|Overpay.{0,4} tab|NaN/);
  });

  test("has its own amount slider, bound to the shared overpayment", () => {
    const onOverpaymentChange = vi.fn();
    const { getByLabelText } = customRender(
      <OverpayVsSaveCompare {...defaultProps} onOverpaymentChange={onOverpaymentChange} />,
    );
    const amount = getByLabelText("Amount each month");
    expect(amount.getAttribute("aria-valuenow")).toBe("300");
    // £20 steps to £2,500, then £100 steps to £10,000 (the same range as the overpay tab).
    expect(amount.getAttribute("aria-valuemax")).toBe("10000");
    fireEvent.change(getByLabelText("Amount each month input"), { target: { value: "400" } });
    expect(onOverpaymentChange).toHaveBeenCalledWith(400);
    // The slider's next stop after £2,500 is £2,600.
    fireEvent.change(amount, { target: { value: "126" } });
    expect(onOverpaymentChange).toHaveBeenLastCalledWith(2600);
  });

  test("with no amount chosen it asks for one in place, not on the Overpay tab", () => {
    const { getByText, container } = customRender(
      <OverpayVsSaveCompare {...defaultProps} overpayment={0} />,
    );
    expect(
      getByText("Choose an amount each month to compare overpaying with saving."),
    ).toBeDefined();
    expect(container.textContent).not.toMatch(/tab/i);
  });

  test("empty profile (all zeros) shows no NaN or Infinity", () => {
    const { container } = customRender(
      <OverpayVsSaveCompare {...defaultProps} interestRate={0} loanAmount={0} remainingTerm={0} />,
    );
    expect(container.textContent ?? "").not.toMatch(/NaN|Infinity/);
  });
});

describe("<OverpayVsSaveCompare /> unknown inputs and caveats", () => {
  const defaultPropsForNotes = {
    loanAmount: 250_000,
    interestRate: 5,
    remainingTerm: 25,
    overpayment: 300,
  };

  test("says what to add rather than 0% when the mortgage details are missing", () => {
    const { getByText, container } = customRender(
      <OverpayVsSaveCompare loanAmount={0} interestRate={0} overpayment={300} remainingTerm={0} />,
    );
    expect(getByText(/Add your mortgage balance, interest rate and years left/)).toBeDefined();
    expect(container.textContent ?? "").not.toMatch(/0\.00%|£\s*0(?:[,.]0+)*(?!\d)/);
  });

  test("the assumptions sit behind the result's info button, without advice", async () => {
    const { container, getByRole, findByRole } = customRender(
      <OverpayVsSaveCompare
        loanAmount={250_000}
        interestRate={5}
        overpayment={300}
        remainingTerm={25}
      />,
    );
    // No visible paragraph under the result.
    expect(container.textContent).not.toMatch(/usually cannot be taken back out/);
    fireEvent.click(getByRole("button", { name: "About this estimate" }));
    const popover = await findByRole("dialog", { name: "What this estimate assumes" });
    expect(popover.textContent).toMatch(/usually cannot be taken back out/);
    expect(popover.textContent).not.toMatch(/early repayment charge|Always keep/);
  });

  test("the savings rate and years notes are named by their sliders", () => {
    const { getByRole } = customRender(<OverpayVsSaveCompare {...defaultPropsForNotes} />);
    const described = (name: string) =>
      (getByRole("slider", { name }).getAttribute("aria-describedby") ?? "")
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ");
    expect(described("Savings interest rate")).toContain("Change it to match your account.");
    openYears();
    expect(described("Years to compare")).toContain("up to the years left on your mortgage");
    // The tax choice names its after-tax rate.
    const select = document.querySelector("select");
    expect(select.getAttribute("aria-describedby")).toContain("overpay-compare-net-rate");
  });

  test("shows rates as entered, not padded to two places", () => {
    const { getByLabelText, getByTestId } = customRender(
      <OverpayVsSaveCompare
        {...{ loanAmount: 250_000, interestRate: 4.5, overpayment: 300, remainingTerm: 25 }}
      />,
    );
    expect((getByLabelText("Savings interest rate input") as HTMLInputElement).value).toBe("4.8%");
    expect(getByTestId("overpay-compare-net-rate").textContent).toContain("4.8%");
    expect(document.body.textContent).not.toMatch(/4\.50%|4\.80%/);
  });

  test("moving the savings rate slider updates the net savings rate", () => {
    const { getByLabelText, getByTestId } = customRender(
      <OverpayVsSaveCompare
        loanAmount={250_000}
        interestRate={5}
        overpayment={300}
        remainingTerm={25}
      />,
    );
    fireEvent.change(getByLabelText("Savings interest rate"), {
      target: { value: "6" },
    });
    expect(getByTestId("overpay-compare-net-rate").textContent).toContain("6%");
  });
});

describe("<OverpayVsSaveCompare /> chart accessibility", () => {
  test("exposes the comparison as a named figure with the formatted net gain", () => {
    const { getByRole } = customRender(
      <OverpayVsSaveCompare
        loanAmount={250_000}
        interestRate={5}
        remainingTerm={25}
        overpayment={300}
      />,
    );

    const figure = getByRole("figure", { name: "Overpay or save comparison" });
    expect(figure.textContent).toMatch(/gives a total £[\d,]+ higher in this estimate/);
  });
});

describe("<OverpayVsSaveCompare /> horizon rule", () => {
  const props = { loanAmount: 250_000, interestRate: 5, overpayment: 300 };

  test("a remaining term under a year gives a 1-year slider and a 1-year simulation", () => {
    const { getByLabelText, container } = customRender(
      <OverpayVsSaveCompare {...props} remainingTerm={0.5} />,
    );
    openYears();
    const horizon = getByLabelText("Years to compare") as HTMLInputElement;
    expect(horizon.min).toBe("1");
    expect(horizon.max).toBe("1");
    expect(horizon.value).toBe("1");
    expect(container.textContent ?? "").toMatch(/over 1 year \(estimate\)/);
    expect(container.textContent ?? "").not.toMatch(/NaN|Infinity/);
  });

  test("the simulated horizon follows the slider and its max is the term rounded down", () => {
    const { getByLabelText, container } = customRender(
      <OverpayVsSaveCompare {...props} remainingTerm={7.9} />,
    );
    openYears();
    const horizon = getByLabelText("Years to compare") as HTMLInputElement;
    expect(horizon.max).toBe("7");
    fireEvent.change(horizon, { target: { value: "5" } });
    expect(container.textContent ?? "").toMatch(/over 5 years \(estimate\)/);
  });
});

describe("<OverpayVsSaveCompare /> outside the UK", () => {
  const props = { loanAmount: 250_000, interestRate: 5, remainingTerm: 25, overpayment: 300 };

  test("offers no UK tax rates and says the savings side is before tax", () => {
    customRender(<OverpayVsSaveCompare {...props} ukRules={false} />);
    fireEvent.click(screen.getByRole("button", { name: /^Show data/ }));
    expect(screen.queryByLabelText("Tax on your savings interest")).toBeNull();
    expect(screen.queryByTestId("overpay-compare-net-rate")).toBeNull();
    expect(document.body.textContent).toMatch(
      /Saving is worth \(estimate\): £[\d,]+, before any tax on the interest\./,
    );
    expect(document.body.textContent).toContain("Interest saved, or earned before tax");
    expect(document.body.textContent).not.toMatch(/after tax|ISA/i);
  });

  test("in the UK the tax choice stays and nothing says before tax", () => {
    customRender(<OverpayVsSaveCompare {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /^Show data/ }));
    expect(screen.getByLabelText("Tax on your savings interest")).toBeDefined();
    expect(document.body.textContent).toContain("Interest saved or earned after tax");
    expect(document.body.textContent).not.toMatch(/before (any )?tax/);
  });
});

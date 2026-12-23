import {
  getLatestSupportedUkTaxYear,
  ONBOARDING_SEED_STORAGE_KEY,
  whatIfGrossChange,
} from "@flump/finance-engine";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  explorerScenario,
  getMarginalRateExplorerDefaults,
  MarginalRateExplorer,
  MarginalRateExplorerStandalone,
  parseStudentLoanPlans,
  pensionAmountLabel,
} from "./MarginalRateExplorer";

/** The value, or a clear failure when the test expected one. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

const DEFAULTS_2026 = { ...getMarginalRateExplorerDefaults(), taxYear: "2026/27" };

const BREAKDOWN = "Where the next £1,000 goes";
/** The breakdown table's text; the table sits in a quiet drawer, closed by default, so open it. */
const breakdown = () => {
  if (!screen.queryByRole("table", { name: BREAKDOWN })) {
    fireEvent.click(screen.getByRole("button", { name: BREAKDOWN }));
  }
  return screen.getByRole("table", { name: BREAKDOWN }).textContent ?? "";
};
const openMoreOptions = () =>
  fireEvent.click(screen.getByRole("button", { name: "Salary and deduction options" }));
const modelPension = () => {
  openMoreOptions();
  fireEvent.click(screen.getByRole("button", { name: "Model a pension contribution" }));
};

describe("MarginalRateExplorer on the tool pages", () => {
  it("keeps the outcome card on the tool pages", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(
      screen.getByTestId("explorer-outcomes").querySelector("[data-kpi-value]"),
    ).not.toBeNull();
  });
});

describe("pensionAmountLabel", () => {
  it("says a relief-at-source amount is what you pay, with relief added on top", () => {
    expect(pensionAmountLabel("relief-at-source")).toBe(
      "What you pay into your pension a year (tax relief is added on top)",
    );
  });

  it("keeps the plain label for the other methods", () => {
    expect(pensionAmountLabel("salary-sacrifice")).toBe("Pension contribution a year");
    expect(pensionAmountLabel("net-pay")).toBe("Pension contribution a year");
  });
});

describe("MarginalRateExplorer", () => {
  it("defaults to £39,000, no pension, no student loan and no Child Benefit", () => {
    expect(getMarginalRateExplorerDefaults()).toMatchObject({
      grossPay: 39_000,
      bonus: 0,
      region: "ENGLAND_NI_WALES",
      pensionMethod: "none",
      studentLoans: "",
      childBenefit: false,
      children: 1,
      extraPension: 0,
    });
  });

  it("shows the same next £1,000 as whatIfGrossChange for the default (£720)", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    const expected = whatIfGrossChange(explorerScenario(DEFAULTS_2026), 1000);
    expect(expected.deltaTakeHome).toBe(720);
    // Take-home shows once, in the card: the table lists only the deductions.
    expect(screen.queryByText(/Of the next £1,000 of pay/)).toBeNull();
    expect(breakdown()).not.toContain("£720");
    expect(breakdown()).toContain("£200");
    expect(breakdown()).toContain("£80");
    const outcomes = screen.getByTestId("explorer-outcomes");
    expect(outcomes.textContent).toContain("Estimated take-home from the next £1,000");
    expect(outcomes.textContent).toContain("£720");
    // The share deducted is the rest of the £1,000: a caption with no figure, not a second card.
    expect(outcomes.textContent).toContain("The rest goes to tax and other deductions.");
    expect(outcomes.textContent).not.toContain("Estimated take-home a year");
    expect(outcomes.textContent).not.toContain("%");
    // Every 2026/27 vector is signed (Fable decider, 24 Nov 2026), so no unverified notice shows.
    expect(screen.queryByText(/^Unverified estimate\. These tax figures/)).toBeNull();
  });

  it("says once when the year's rules are not verified (provisional 2027/28)", () => {
    // Since 24 Nov 2026 every year to 2026/27 is signed; 2027/28 is announced, not yet law.
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2027/28" }} />);
    expect(screen.getAllByText(/^Unverified estimate\. These tax figures/)).toHaveLength(1);
  });

  it("draws no chart (owner, 18 December 2026)", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.queryByRole("figure")).toBeNull();
    expect(screen.queryByText(/share deducted from the next £1,000, by pay/i)).toBeNull();
    expect(screen.queryByText(/Each dashed line marks a threshold/)).toBeNull();
  });

  it("sits in one outer card when standalone", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    const card = screen.getByTestId("pay-rise-tool");
    expect(card.contains(screen.getByTestId("marginal-rate-explorer"))).toBe(true);
  });

  it("hides no sign-up button unless a caller asks for one", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.queryByRole("button", { name: /sign up|invite/i })).toBeNull();
  });

  it("shows the sign-up button under the headline result and pre-fills the pay entered", () => {
    const onSave = vi.fn();
    render(
      <MarginalRateExplorerStandalone
        ctaText="Interactive preview →"
        initialValues={{ taxYear: "2026/27" }}
        persistSeed={false}
        onSaveAndContinue={onSave}
      />,
    );
    const cta = screen.getByRole("button", { name: "Interactive preview" });
    const outcomes = screen.getByTestId("explorer-outcomes");
    const panel = screen.getByTestId("take-home-delta-panel");
    expect(outcomes.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cta.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(cta);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ annualIncome: 39_000 }));
  });

  it("keeps the breakdown in a closed drawer, and puts the explainer above the notice", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.queryByRole("table", { name: BREAKDOWN })).toBeNull();
    expect(screen.getByRole("button", { name: BREAKDOWN })).toBeDefined();
    const explainer = screen.getByRole("button", { name: "How this is worked out" });
    const notice = screen.getByTestId("projection-notice");
    expect(
      explainer.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("adds no section heading of its own, embedded or not", () => {
    const { container, unmount } = render(
      <MarginalRateExplorerStandalone embedded initialValues={{ taxYear: "2026/27" }} />,
    );
    expect(container.querySelectorAll("h1, h2, h3, h4, h5, h6")).toHaveLength(0);
    unmount();
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
  });

  it("shows the fallback-rates banner when today's tax year has no rates yet", () => {
    const latest = getLatestSupportedUkTaxYear();
    const now = new Date(Date.UTC(Number(latest.slice(0, 4)) + 1, 5, 1));
    render(<MarginalRateExplorerStandalone now={now} />);
    expect(screen.getByTestId("tax-rates-status-banner").textContent).toContain(
      `Using ${latest} rates`,
    );
  });

  it("shows no fallback banner when today's tax year has its own rates", () => {
    render(<MarginalRateExplorerStandalone now={new Date(Date.UTC(2026, 5, 1))} />);
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
  });

  it("is controlled: inputs call onChange and never change values by themselves", () => {
    const onChange = vi.fn();
    render(<MarginalRateExplorer values={DEFAULTS_2026} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Pay before tax a year"), {
      target: { value: "60000" },
    });
    expect(onChange).toHaveBeenCalledWith("grossPay", 60_000);
  });

  it("pre-fills the extra pension at £1,000 and previews it", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    // Inside Salary and deduction options, not a second full button beside it.
    expect(screen.queryByRole("button", { name: "Model a pension contribution" })).toBeNull();
    modelPension();
    const pill = screen.getByLabelText<HTMLInputElement>("Extra pension contribution input");
    expect(pill.value).toBe("£1,000");
    expect(screen.getByTestId("take-home-delta-pension").textContent).toBe(
      "An extra £1,000 a year into your pension would lower take-home by an estimated £720, and £1,000 would reach your pension.",
    );
    fireEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    expect(
      screen.getByText("The pension contribution is modelled as salary sacrifice."),
    ).toBeDefined();
  });

  it("offers the year's student loan plans under Salary and deduction options, closed by default", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.queryByRole("group", { name: "Student loan plans" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Salary and deduction options" }));
    const group = screen.getByRole("group", { name: "Student loan plans" });
    expect(within(group).getByLabelText("Plan 2")).toBeDefined();
    expect(within(group).getByLabelText("Postgraduate loan")).toBeDefined();
    fireEvent.click(within(group).getByLabelText("Plan 2"));
    expect(breakdown()).toContain("Student loan");
  });

  it("lists the Child Benefit charge when Child Benefit is on and pay is in its range", () => {
    // £70,000 is between the 2026/27 charge's £60,000 start and £80,000 end, so the next £1,000
    // carries some of the charge.
    render(
      <MarginalRateExplorerStandalone
        initialValues={{ taxYear: "2026/27", grossPay: 70_000, childBenefit: true, children: 2 }}
      />,
    );
    expect(breakdown()).toContain("Child Benefit charge");
  });

  it("drops a plan the chosen tax year does not have before it reaches the engine", () => {
    expect(
      explorerScenario({ ...DEFAULTS_2026, taxYear: "2022/23", studentLoans: "plan5+plan2" })
        .studentLoans,
    ).toEqual(["plan2"]);
    render(
      <MarginalRateExplorerStandalone
        initialValues={{ taxYear: "2026/27", studentLoans: "plan5" }}
      />,
    );
    expect(breakdown()).toContain("Student loan");
    openMoreOptions();
    fireEvent.change(screen.getByLabelText("Tax year"), { target: { value: "2022/23" } });
    expect(breakdown()).not.toContain("Student loan");
    expect(screen.queryByLabelText("Plan 5")).toBeNull();
  });

  it("keeps the extra pension slider when dragged to £0", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    modelPension();
    fireEvent.change(screen.getByLabelText("Extra pension contribution"), {
      target: { value: "0" },
    });
    expect(screen.getByLabelText("Extra pension contribution")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Model a pension contribution" })).toBeNull();
  });

  it("closes the extra pension slider when the value is reset from outside", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MarginalRateExplorer
        values={{ ...DEFAULTS_2026, extraPension: 1000 }}
        onChange={onChange}
      />,
    );
    // Salary and deduction options opens itself when an extra pension is already set.
    expect(screen.getByLabelText("Extra pension contribution")).toBeDefined();
    rerender(<MarginalRateExplorer values={DEFAULTS_2026} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Model a pension contribution" })).toBeDefined();
  });

  it("does not use a KpiStrip for scenario outcomes", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    // One outcome; the share deducted is its complement, so it is the caption.
    expect(screen.getByTestId("explorer-outcomes").children).toHaveLength(1);
    expect(document.getElementById("marginal-rate-explorer")).not.toBeNull();
  });

  it("shows the tax year once, at the top of the results above the outcome card", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    const badges = screen.getAllByText("As at tax year 2026/27");
    expect(badges).toHaveLength(1);
    const outcomes = screen.getByTestId("explorer-outcomes");
    expect(
      defined(badges[0]).compareDocumentPosition(outcomes) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Not in the "next £1,000" panel header.
    expect(
      within(screen.getByTestId("take-home-delta-panel")).queryByText(/As at tax year/),
    ).toBeNull();
  });

  it("shows two inputs, with region, pension type and the extra pension under Salary and deduction options", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    // Gross pay and bonus.
    expect(screen.getAllByRole("slider")).toHaveLength(2);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByLabelText("Where you pay tax")).toBeNull();
    openMoreOptions();
    const before = breakdown();
    fireEvent.change(screen.getByLabelText("Where you pay tax"), {
      target: { value: "SCOTLAND" },
    });
    expect(screen.getByLabelText("Pension contribution type")).toBeDefined();
    expect(breakdown()).not.toBe(before);
  });

  it("parses plan strings in a fixed order", () => {
    expect(parseStudentLoanPlans("postgrad+plan2+nonsense")).toEqual(["plan2", "postgrad"]);
    expect(parseStudentLoanPlans("")).toEqual([]);
  });
});

describe("MarginalRateExplorer in 2027/28 (refused rates)", () => {
  it("shows the Scottish refusal line in place of the results", () => {
    render(
      <MarginalRateExplorerStandalone
        initialValues={{ taxYear: "2027/28", region: "SCOTLAND" }}
        now={new Date("2027-05-01T12:00:00Z")}
      />,
    );
    expect(
      screen.getByText(
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      ),
    ).toBeDefined();
    expect(screen.queryByTestId("explorer-outcomes")).toBeNull();
  });

  it("says a chosen Plan 1 is left out in 2027/28", () => {
    render(
      <MarginalRateExplorerStandalone
        initialValues={{ taxYear: "2027/28", studentLoans: "plan1" }}
        now={new Date("2027-05-01T12:00:00Z")}
      />,
    );
    expect(
      screen.getByText(
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
      ),
    ).toBeDefined();
    expect(screen.getByTestId("explorer-outcomes")).toBeDefined();
  });
});

describe("MarginalRateExplorerStandalone sign-up button", () => {
  it("shows the default label when only a callback is passed", () => {
    render(
      <MarginalRateExplorerStandalone
        initialValues={{ taxYear: "2026/27" }}
        persistSeed={false}
        onSaveAndContinue={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Continue to sign up" })).toBeDefined();
  });

  it("leaves the onboarding seed unset when persistSeed is false", () => {
    localStorage.removeItem(ONBOARDING_SEED_STORAGE_KEY);
    const onSave = vi.fn();
    render(
      <MarginalRateExplorerStandalone
        ctaText="Save and continue"
        persistSeed={false}
        onSaveAndContinue={onSave}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(onSave).toHaveBeenCalled();
    expect(localStorage.getItem(ONBOARDING_SEED_STORAGE_KEY)).toBeNull();
  });
});

describe("explorerScenario", () => {
  it("passes the bonus, the pension and the number of children to the engine", () => {
    const scenario = explorerScenario({
      ...DEFAULTS_2026,
      bonus: 5000,
      pensionMethod: "net-pay",
      pensionAmount: 2400,
      childBenefit: true,
      children: 3,
    });
    expect(scenario.bonus).toBe(5000);
    expect(scenario.pension).toEqual({ method: "net-pay", amount: 2400 });
    expect(scenario.childBenefit).toEqual({ children: 3 });
  });

  it("clamps a negative pension to zero and counts at least one whole child", () => {
    const scenario = explorerScenario({
      ...DEFAULTS_2026,
      pensionMethod: "salary-sacrifice",
      pensionAmount: -50,
      childBenefit: true,
      children: 0,
    });
    expect(scenario.pension).toEqual({ method: "salary-sacrifice", amount: 0 });
    expect(scenario.childBenefit).toEqual({ children: 1 });
    // 2.6 children rounds to 3.
    expect(
      explorerScenario({ ...DEFAULTS_2026, childBenefit: true, children: 2.6 }).childBenefit,
    ).toEqual({ children: 3 });
  });
});

const renderControlled = (values = DEFAULTS_2026) => {
  const onChange = vi.fn();
  const view = render(<MarginalRateExplorer values={values} onChange={onChange} />);
  openMoreOptions();
  return { onChange, ...view };
};

const slider = (name: string) => screen.getByRole("slider", { name });

describe("MarginalRateExplorer controls", () => {
  it("reports each input through onChange", () => {
    const { onChange } = renderControlled({
      ...DEFAULTS_2026,
      pensionMethod: "salary-sacrifice",
      childBenefit: true,
      children: 1,
    });
    fireEvent.change(slider("Bonus a year"), { target: { value: "4000" } });
    expect(onChange).toHaveBeenCalledWith("bonus", 4000);
    fireEvent.change(screen.getByLabelText("Where you pay tax"), { target: { value: "SCOTLAND" } });
    expect(onChange).toHaveBeenCalledWith("region", "SCOTLAND");
    fireEvent.change(screen.getByLabelText("Pension contribution type"), {
      target: { value: "net-pay" },
    });
    expect(onChange).toHaveBeenCalledWith("pensionMethod", "net-pay");
    fireEvent.change(slider("Pension contribution a year"), { target: { value: "3000" } });
    expect(onChange).toHaveBeenCalledWith("pensionAmount", 3000);
    fireEvent.click(screen.getByLabelText("Include Child Benefit"));
    expect(onChange).toHaveBeenCalledWith("childBenefit", false);
    fireEvent.change(slider("Children receiving Child Benefit"), { target: { value: "2" } });
    expect(onChange).toHaveBeenCalledWith("children", 2);
  });

  it("shows the pension amount only once a pension type is chosen", () => {
    renderControlled();
    expect(screen.queryByRole("slider", { name: "Pension contribution a year" })).toBeNull();
  });

  it("offers both regions, England first", () => {
    renderControlled();
    const options = [...screen.getByLabelText<HTMLSelectElement>("Where you pay tax").options].map(
      (o) => o.value,
    );
    expect(options).toEqual(["ENGLAND_NI_WALES", "SCOTLAND"]);
  });

  it("adds and removes student loan plans, keeping the fixed plan order", () => {
    const { onChange } = renderControlled({ ...DEFAULTS_2026, studentLoans: "postgrad" });
    fireEvent.click(screen.getByLabelText("Plan 2"));
    expect(onChange).toHaveBeenLastCalledWith("studentLoans", "plan2+postgrad");
    fireEvent.click(screen.getByLabelText("Postgraduate loan"));
    expect(onChange).toHaveBeenLastCalledWith("studentLoans", "");
  });

  it("lists the tax years newest first", () => {
    renderControlled();
    const years = [...screen.getByLabelText<HTMLSelectElement>("Tax year").options].map(
      (o) => o.value,
    );
    expect(years.length).toBeGreaterThan(1);
    expect(years).toEqual([...years].sort().reverse());
  });

  it("opens the extra pension slider at once and asks for £1,000", () => {
    const { onChange } = renderControlled();
    fireEvent.click(screen.getByRole("button", { name: "Model a pension contribution" }));
    expect(onChange).toHaveBeenCalledWith("extraPension", 1000);
    // The parent has not passed the new value back yet, and the slider is already open.
    expect(slider("Extra pension contribution")).toBeDefined();
  });

  it("reports the extra pension slider through onChange", () => {
    const onChange = vi.fn();
    // Salary and deduction options opens itself when an extra pension is set.
    render(
      <MarginalRateExplorer
        values={{ ...DEFAULTS_2026, extraPension: 1000 }}
        onChange={onChange}
      />,
    );
    fireEvent.change(slider("Extra pension contribution"), { target: { value: "2500" } });
    expect(onChange).toHaveBeenCalledWith("extraPension", 2500);
  });

  it("closes the extra pension slider on an outside reset after it was moved or opened", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MarginalRateExplorer
        values={{ ...DEFAULTS_2026, extraPension: 1000 }}
        onChange={onChange}
      />,
    );
    fireEvent.change(slider("Extra pension contribution"), { target: { value: "2000" } });
    rerender(<MarginalRateExplorer values={DEFAULTS_2026} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Model a pension contribution" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Model a pension contribution" }));
    rerender(
      <MarginalRateExplorer
        values={{ ...DEFAULTS_2026, extraPension: 1000 }}
        onChange={onChange}
      />,
    );
    rerender(<MarginalRateExplorer values={DEFAULTS_2026} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Model a pension contribution" })).toBeDefined();
  });
});

const banner = () => screen.getByTestId("tax-rates-status-banner").textContent;

const withPension = (extraPension: number) => (
  <MarginalRateExplorer values={{ ...DEFAULTS_2026, extraPension }} onChange={vi.fn()} />
);

describe("MarginalRateExplorer results", () => {
  it("keeps the slider at £0 when the contribution was first set from outside", () => {
    const { rerender } = render(withPension(0));
    openMoreOptions();
    rerender(withPension(1000));
    fireEvent.change(slider("Extra pension contribution"), { target: { value: "0" } });
    rerender(withPension(0));
    expect(slider("Extra pension contribution")).toBeDefined();
  });

  it("shows no sign-up button when its label is null, even with a callback", () => {
    render(
      <MarginalRateExplorerStandalone
        ctaText={null}
        initialValues={{ taxYear: "2026/27" }}
        onSaveAndContinue={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: /sign up/i })).toBeNull();
  });

  it("shows no pension preview when no extra pension is set", () => {
    render(<MarginalRateExplorer values={DEFAULTS_2026} onChange={vi.fn()} />);
    expect(screen.queryByTestId("take-home-delta-pension")).toBeNull();
  });

  it("shows pence when the next £1,000 crosses a threshold", () => {
    render(
      <MarginalRateExplorer values={{ ...DEFAULTS_2026, grossPay: 49_500 }} onChange={vi.fn()} />,
    );
    // £49,500 to £50,270: £770 keeps 72% (20% tax, 8% NI) = £554.40.
    // £50,270 to £50,500: £230 keeps 58% (40% tax, 2% NI) = £133.40. Total £687.80.
    expect(screen.getByTestId("explorer-outcomes").textContent).toContain("£687.80");
  });

  it("says a plan is left out when one of two chosen plans has no threshold for the year", () => {
    render(
      <MarginalRateExplorer
        now={new Date("2027-05-01T12:00:00Z")}
        values={{ ...DEFAULTS_2026, taxYear: "2027/28", studentLoans: "plan1+plan2" }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("explorer-loan-left-out")).toBeDefined();
  });

  it("says the rates are not in Flump yet only for the year standing in for today's", () => {
    const latest = getLatestSupportedUkTaxYear();
    const now = new Date(Date.UTC(Number(latest.slice(0, 4)) + 1, 5, 1));
    expect(latest).not.toBe("2026/27");
    const { rerender } = render(
      <MarginalRateExplorer
        now={now}
        values={{ ...DEFAULTS_2026, taxYear: latest }}
        onChange={vi.fn()}
      />,
    );
    expect(banner()).toContain(`Using ${latest} rates. The`);
    expect(banner()).toContain("rates are not in Flump yet");
    // An earlier year chosen on purpose is out of date, not a stand-in.
    rerender(<MarginalRateExplorer now={now} values={DEFAULTS_2026} onChange={vi.fn()} />);
    expect(banner()).toContain("Using 2026/27 rates, not");
    expect(banner()).not.toContain("not in Flump yet");
  });

  it("updates the refusal when the values change", () => {
    const onChange = vi.fn();
    const now = new Date("2027-05-01T12:00:00Z");
    const values = { ...DEFAULTS_2026, taxYear: "2027/28" };
    const { rerender } = render(
      <MarginalRateExplorer now={now} values={values} onChange={onChange} />,
    );
    expect(screen.queryByTestId("explorer-refusal")).toBeNull();
    rerender(
      <MarginalRateExplorer
        now={now}
        values={{ ...values, region: "SCOTLAND" }}
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId("explorer-refusal")).toBeDefined();
  });

  it("announces pence when the next £1,000 crosses a threshold", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <MarginalRateExplorer values={DEFAULTS_2026} onChange={vi.fn()} />,
      );
      rerender(
        <MarginalRateExplorer values={{ ...DEFAULTS_2026, grossPay: 49_500 }} onChange={vi.fn()} />,
      );
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      // £687.80, worked out in the test above.
      expect(
        screen.getAllByRole("status").some((s) => s.textContent?.includes("an estimated £687.80")),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

/**
 * The household's answer to whose saved income is higher (E34 C6, signed-in pages only). By hand,
 * 2026/27, £70,000, England, no pension, one child: the next £1,000 is taxed 40% (£400) and 2% NI
 * (£20); the Child Benefit charge goes from 50% of £1,433 (£716) to 55% (£788), £72 more. With the
 * charge on the person: £1,000 - £400 - £20 - £72 = £508. With it on the other member: £580.
 */
const outcome = () => screen.getByTestId("explorer-outcomes").textContent ?? "";
const note = () => screen.queryByTestId("explorer-household-child-benefit");

describe("MarginalRateExplorer with the household's Child Benefit answer (E34 C6)", () => {
  const WITH_CHILD_BENEFIT = {
    ...DEFAULTS_2026,
    grossPay: 70_000,
    childBenefit: true,
    children: 1,
  };
  const renderWith = (
    householdHigherIncome: "you" | "other" | "equal" | null | undefined,
    values = WITH_CHILD_BENEFIT,
  ) =>
    render(
      <MarginalRateExplorer
        householdHigherIncome={householdHigherIncome}
        values={values}
        onChange={vi.fn()}
      />,
    );
  const ALWAYS = [
    "Uses saved salaries, checked at most once every 30 days, not the change you are trying here.",
    "This applies if you are married or civil partners and not separated, or living together as a couple.",
  ];

  it("with no answer, the page is exactly as today: the charge is included and no line shows", () => {
    for (const answer of [null, undefined]) {
      const { unmount } = renderWith(answer);
      expect(outcome()).toContain("£508");
      openMoreOptions();
      expect(note()).toBeNull();
      unmount();
    }
  });

  it("'you': the charge falls on the person and is included", () => {
    renderWith("you");
    expect(outcome()).toContain("£508");
    openMoreOptions();
    const lines = Array.from(defined(note() ?? undefined).querySelectorAll("p")).map(
      (p) => p.textContent,
    );
    expect(lines).toEqual([
      "Based on both saved incomes, any Child Benefit charge falls on you.",
      ...ALWAYS,
    ]);
    expect(screen.queryByRole("switch", { name: "I claim it" })).toBeNull();
  });

  it("'other': the charge falls on the other member and is left out", () => {
    renderWith("other");
    expect(outcome()).toContain("£580");
    openMoreOptions();
    expect(note()?.textContent).toContain(
      "Based on both saved incomes, the Child Benefit charge falls on the other member, so it is not included.",
    );
  });

  it("'equal': the charge follows the session-only I claim it switch, off by default", () => {
    renderWith("equal");
    expect(outcome()).toContain("£580");
    openMoreOptions();
    expect(note()?.textContent).toContain(
      "Your saved incomes are equal, so the charge falls on whoever claims Child Benefit.",
    );
    const claim = screen.getByRole<HTMLInputElement>("switch", { name: "I claim it" });
    expect(claim.checked).toBe(false);
    fireEvent.click(claim);
    expect(outcome()).toContain("£508");
    // The workings never call either person the higher earner on equal incomes.
    fireEvent.click(screen.getByRole("button", { name: /How this is worked out/ }));
    expect(
      screen.getByText("Any Child Benefit charge falls on you, so it is included."),
    ).toBeTruthy();
    expect(screen.queryByText(/higher earner/)).toBeNull();
    for (const line of ALWAYS) {
      expect(note()?.textContent).toContain(line);
    }
  });

  it("with Child Benefit off, the answer changes nothing and no line shows", () => {
    renderWith("other", { ...WITH_CHILD_BENEFIT, childBenefit: false });
    // No charge either way: £1,000 - £400 - £20 = £580.
    expect(outcome()).toContain("£580");
    openMoreOptions();
    expect(note()).toBeNull();
  });
});

describe("MarginalRateExplorerStandalone passes the household's answer through (E34 C6)", () => {
  // The same case worked by hand above: £508 with the charge on the person, £580 without it.
  const WITH_CHILD_BENEFIT = {
    ...DEFAULTS_2026,
    grossPay: 70_000,
    childBenefit: true,
    children: 1,
  };

  it("'other' leaves the charge out and shows the line", () => {
    render(
      <MarginalRateExplorerStandalone
        householdHigherIncome="other"
        initialValues={WITH_CHILD_BENEFIT}
      />,
    );
    expect(outcome()).toContain("£580");
    openMoreOptions();
    expect(note()?.textContent).toContain(
      "Based on both saved incomes, the Child Benefit charge falls on the other member, so it is not included.",
    );
  });

  it("left out, the charge is included and no line shows", () => {
    render(<MarginalRateExplorerStandalone initialValues={WITH_CHILD_BENEFIT} />);
    expect(outcome()).toContain("£508");
    openMoreOptions();
    expect(note()).toBeNull();
  });
});

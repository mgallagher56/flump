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
const CHART_TITLE = "Estimated share deducted from the next £1,000, by pay";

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

describe("MarginalRateExplorer inside a ScenarioZone", () => {
  it("puts the outcome on the zone surface, with no card, and marks only your pay", () => {
    render(
      <MarginalRateExplorer
        inScenarioZone
        showNotice={false}
        values={{ ...DEFAULTS_2026, grossPay: 58_000 }}
        onChange={vi.fn()}
      />,
    );
    const outcome = screen.getByTestId("explorer-outcomes");
    expect(outcome.querySelector("[data-kpi-value]")).toBeNull();
    expect(within(outcome).getByText("Estimated take-home from the next £1,000")).toBeDefined();
    // One marker, "Your pay"; no threshold lines, no axis title, a short title.
    expect(screen.queryAllByTestId("marginal-rate-threshold")).toHaveLength(0);
    expect(screen.getByTestId("marginal-rate-your-pay")).toBeDefined();
    expect(screen.queryByText("Pay before tax")).toBeNull();
    expect(screen.getByRole("heading", { name: "Share deducted, by pay" })).toBeDefined();
    // The pay starts at the saved figure, so its slider waits under "Salary and deduction options".
    expect(screen.queryByLabelText("Pay before tax a year")).toBeNull();
    expect(screen.getByLabelText("Bonus a year")).toBeDefined();
    // The tax year and the caption wait in the one disclosure, so the first view is the outcome.
    expect(screen.queryByText(/^As at tax year/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    expect(screen.getByText(/^As at tax year/)).toBeDefined();
    expect(screen.getByText("The rest goes to tax and other deductions.")).toBeDefined();
  });

  it("shows one line under the zone chart with the outcome in words, two figures at most", () => {
    const values = { ...DEFAULTS_2026, grossPay: 58_000 };
    render(
      <MarginalRateExplorer inScenarioZone showNotice={false} values={values} onChange={vi.fn()} />,
    );
    const figure = screen.getByRole("figure", { name: "Share deducted, by pay" });
    const summary = document.getElementById(figure.getAttribute("aria-describedby") ?? "");
    expect(summary?.textContent).toMatch(/^Of the next £1,000, about £[\d,]+ reaches your pay\.$/);
    expect(summary?.textContent?.match(/£[\d,]+/g)).toHaveLength(2);
    expect(summary?.className).toContain("textStyle_body.sm");
  });

  it("ends with one quiet disclosure holding the breakdown, the assumptions and the chart data", () => {
    render(
      <MarginalRateExplorer
        inScenarioZone
        showNotice={false}
        values={{ ...DEFAULTS_2026, grossPay: 58_000 }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Show data" })).toBeNull();
    expect(screen.queryByRole("button", { name: BREAKDOWN })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    expect(screen.getByRole("table", { name: BREAKDOWN })).toBeDefined();
    expect(screen.getByRole("table", { name: CHART_TITLE })).toBeDefined();
    // "Salary and deduction options" is the quiet text-link drawer here, named by its title open or closed.
    fireEvent.click(screen.getByRole("button", { name: "Salary and deduction options" }));
    expect(
      screen
        .getByRole("button", { name: "Salary and deduction options" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("keeps the card and every threshold on the tool pages", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(
      screen.getByTestId("explorer-outcomes").querySelector("[data-kpi-value]"),
    ).not.toBeNull();
    expect(screen.getAllByTestId("marginal-rate-threshold").length).toBeGreaterThan(2);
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

  it("says once, outside the chart, when the year's rules are not verified (provisional 2027/28)", () => {
    // Since 24 Nov 2026 every year to 2026/27 is signed; 2027/28 is announced, not yet law.
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2027/28" }} />);
    const figure = screen.getByRole("figure", { name: CHART_TITLE });
    expect(within(figure).queryByText(/^Unverified estimate\. These tax figures/)).toBeNull();
    expect(screen.getAllByText(/^Unverified estimate\. These tax figures/)).toHaveLength(1);
  });

  it("draws the chart with thresholds and your pay, with a summary that repeats no figure", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    const figure = screen.getByRole("figure", { name: CHART_TITLE });
    expect(figure.getAttribute("aria-describedby")).toBeTruthy();
    const summaryId = figure.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(summaryId)?.textContent).toBe(
      "Each step is a threshold where more of each extra pound is deducted.",
    );
    expect(screen.getAllByTestId("marginal-rate-threshold").length).toBeGreaterThan(3);
    expect(screen.getByTestId("marginal-rate-your-pay")).toBeDefined();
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
    const figure = screen.getByRole("figure", { name: CHART_TITLE });
    expect(outcomes.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cta.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it("uses h2 section headings when embedded, h3 otherwise, and headingLevel overrides", () => {
    const { container, unmount } = render(
      <MarginalRateExplorerStandalone embedded initialValues={{ taxYear: "2026/27" }} />,
    );
    const levels = () =>
      [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((h) => h.tagName);
    expect(new Set(levels())).toEqual(new Set(["H2"]));
    expect(screen.getByRole("heading", { level: 2, name: CHART_TITLE })).toBeDefined();
    unmount();
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    expect(screen.getByRole("heading", { level: 3, name: CHART_TITLE })).toBeDefined();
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
    const pill = screen.getByLabelText("Extra pension contribution input") as HTMLInputElement;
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

  it("adds the Child Benefit charge zone when Child Benefit is on", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ childBenefit: true, children: 2 }} />);
    expect(screen.getAllByTestId("marginal-rate-stepped-zone")).toHaveLength(1);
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

  it("keeps the chart summary for screen readers only, as the note under the chart says the same", () => {
    render(<MarginalRateExplorerStandalone initialValues={{ taxYear: "2026/27" }} />);
    const figure = screen.getByRole("figure", { name: CHART_TITLE });
    const summary = document.getElementById(figure.getAttribute("aria-describedby") ?? "");
    expect(summary?.className).not.toContain("textStyle_body.sm");
    expect(screen.getByText(/Each dashed line marks a threshold/)).toBeDefined();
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

describe("MarginalRateExplorer controls", () => {
  const renderControlled = (values = DEFAULTS_2026) => {
    const onChange = vi.fn();
    const view = render(<MarginalRateExplorer values={values} onChange={onChange} />);
    openMoreOptions();
    return { onChange, ...view };
  };
  const slider = (name: string) => screen.getByRole("slider", { name });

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
    const options = [
      ...(screen.getByLabelText("Where you pay tax") as HTMLSelectElement).options,
    ].map((o) => o.value);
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
    const years = [...(screen.getByLabelText("Tax year") as HTMLSelectElement).options].map(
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

describe("MarginalRateExplorer results", () => {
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

  it("counts pay of exactly £150,000 as on the chart, and more as above it", () => {
    const above = /Your pay is above the £150,000 the chart goes up to/;
    const { rerender } = render(
      <MarginalRateExplorer values={{ ...DEFAULTS_2026, grossPay: 150_000 }} onChange={vi.fn()} />,
    );
    expect(screen.queryByText(above)).toBeNull();
    rerender(
      <MarginalRateExplorer values={{ ...DEFAULTS_2026, grossPay: 150_500 }} onChange={vi.fn()} />,
    );
    expect(screen.getByText(above)).toBeDefined();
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
    const banner = () => screen.getByTestId("tax-rates-status-banner").textContent;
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

  it("updates the refusal and the chart when the values change", () => {
    const onChange = vi.fn();
    const now = new Date("2027-05-01T12:00:00Z");
    const values = { ...DEFAULTS_2026, taxYear: "2027/28" };
    const { rerender } = render(
      <MarginalRateExplorer now={now} values={values} onChange={onChange} />,
    );
    expect(screen.queryAllByTestId("marginal-rate-stepped-zone")).toHaveLength(0);
    rerender(
      <MarginalRateExplorer
        now={now}
        values={{ ...values, childBenefit: true, children: 2 }}
        onChange={onChange}
      />,
    );
    expect(screen.getAllByTestId("marginal-rate-stepped-zone")).toHaveLength(1);
    rerender(
      <MarginalRateExplorer
        now={now}
        values={{ ...values, region: "SCOTLAND" }}
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId("explorer-refusal")).toBeDefined();
  });

  it("redraws the chart line and thresholds when Child Benefit is turned on", () => {
    const line = () => screen.getByTestId("marginal-rate-line").getAttribute("points");
    const thresholds = () =>
      screen.getAllByTestId("marginal-rate-threshold").map((g) => g.textContent);
    const { rerender } = render(<MarginalRateExplorer values={DEFAULTS_2026} onChange={vi.fn()} />);
    const beforeLine = line();
    const beforeThresholds = thresholds();
    rerender(
      <MarginalRateExplorer
        values={{ ...DEFAULTS_2026, childBenefit: true, children: 2 }}
        onChange={vi.fn()}
      />,
    );
    expect(line()).not.toBe(beforeLine);
    expect(thresholds()).not.toEqual(beforeThresholds);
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

  it("uses h3 section headings by default", () => {
    render(<MarginalRateExplorer values={DEFAULTS_2026} onChange={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 3, name: CHART_TITLE })).toBeDefined();
  });
});

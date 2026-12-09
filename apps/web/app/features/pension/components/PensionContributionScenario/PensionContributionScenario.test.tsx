import { pensionZoneSummary } from "@flump/finance-engine";
import type { ProfileFacts } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useScenarioState } from "~/hooks/useScenarioState";
import {
  PENSION_ZONE_SHOW_LABEL,
  PENSION_ZONE_TITLE,
  PensionContributionScenario,
} from "./PensionContributionScenario";
import type { PensionContributionScenarioState } from "./PensionContributionScenario";

vi.mock("react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

const FACTS: ProfileFacts = {
  annualSalary: 60_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: true,
};

let current: PensionContributionScenarioState;
const Harness: FC<{ hasSalary?: boolean }> = ({ hasSalary = true }) => {
  const scenario = useScenarioState({ contributionPercent: 5 });
  useEffect(() => {
    current = scenario;
  }, [scenario]);
  return (
    <PensionContributionScenario
      hasSalary={hasSalary}
      salary={hasSalary ? 60_000 : 0}
      savedEmployeePercent={5}
      scenario={scenario}
      takeHomeFacts={FACTS}
    />
  );
};

const zone = () => screen.getByRole("region", { name: PENSION_ZONE_TITLE });
const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: PENSION_ZONE_SHOW_LABEL }));

describe("<PensionContributionScenario />", () => {
  it("starts closed with the saved starting figures, then the last illustration once changed", () => {
    render(<Harness />);
    const toggle = screen.getByRole("button", { name: PENSION_ZONE_SHOW_LABEL });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("slider")).toBeNull();
    // Saved: 5% of £60,000, which is 3,000 a year ÷ 12 = £250 a month.
    expect(
      screen.getByText(
        "Starting from your contribution of 5% of your £60,000 salary, about £250 a month.",
      ),
    ).toBeTruthy();
    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText("Your contribution"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Hide estimate" }));
    expect(screen.getByText("Your illustration: a contribution of 8% instead of 5%.")).toBeTruthy();
  });

  it("words half percentages with one decimal place in the summary", () => {
    // 5.5% of £42,500: one decimal kept, whole pounds with a thousands comma. The pounds:
    // 42,500 × 0.055 = 2,337.50 a year; ÷ 12 = £194.79, about £195 a month.
    expect(pensionZoneSummary(42_500, 5.5, 5.5, false)).toBe(
      "Starting from your contribution of 5.5% of your £42,500 salary, about £195 a month.",
    );
    expect(pensionZoneSummary(42_500, 5.5, 7, true)).toBe(
      "Your illustration: a contribution of 7% instead of 5.5%.",
    );
  });

  it("is one zone with one input and the take-home outcome, with no tabs or pension projection", () => {
    render(<Harness />);
    openZone();
    expect(within(zone()).getAllByRole("slider")).toHaveLength(1);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByText("No change")).toBeTruthy();
    expect(zone().textContent).not.toMatch(/Estimated pot|at retirement|income a month/i);
  });

  it("moving your contribution shows the take-home change and can be reset", () => {
    render(<Harness />);
    openZone();
    fireEvent.change(screen.getByLabelText("Your contribution"), { target: { value: "8" } });
    expect(current.values.contributionPercent).toBe(8);
    // 8% of £60,000: 4,800 a year ÷ 12 = £400 a month.
    expect(screen.getByText("About £400 a month. Edited. Not saved.")).toBeTruthy();
    expect(document.querySelector('[data-figure="takeHome.delta"]')?.textContent).toMatch(
      /^-£[\d,]+ a month$/,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(current.values.contributionPercent).toBe(5);
  });

  it("without a saved salary, asks for it instead of showing a figure", () => {
    render(<Harness hasSalary={false} />);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(zone().textContent).toContain("to see the effect of a change on your take-home pay.");
    expect(screen.getByRole("link", { name: "Profile" }).getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
  });
});

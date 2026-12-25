import { OWN_PENSION, ZONE } from "@flump/copy/pension";
import type { ProfileFacts } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { FC, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useScenarioState } from "~/hooks/useScenarioState";
import { OwnContributionScenario } from "./OwnContributionScenario";

vi.mock("react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

const FACTS: ProfileFacts = {
  annualSalary: 60_000,
  employmentType: "self-employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: null,
  isSalarySacrifice: null,
};
const TODAY = new Date("2026-12-04T12:00:00Z");

const Harness: FC<{ hasIncome?: boolean; annualSalary?: number }> = ({
  hasIncome = true,
  annualSalary = 60_000,
}) => {
  const scenario = useScenarioState({ monthly: 200 });
  return (
    <OwnContributionScenario
      hasIncome={hasIncome}
      own={{ savedMonthly: 200, maxMonthly: 4000 }}
      scenario={scenario}
      takeHomeFacts={{ ...FACTS, annualSalary }}
      today={TODAY}
    />
  );
};

const zone = () => screen.getByRole("region", { name: ZONE.title });
const openZone = () => fireEvent.click(screen.getByRole("button", { name: OWN_PENSION.show }));

describe("<OwnContributionScenario />", () => {
  it("starts closed from what the person pays now, before the top-up", () => {
    render(<Harness />);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(
      screen.getByText("Starting from the £200 a month you pay in now before the top-up is added."),
    ).toBeTruthy();
  });

  it("£200 to £400 a month: £150 less take-home, £250 more in the pension, £100 covered", () => {
    render(<Harness />);
    openZone();
    fireEvent.change(screen.getByLabelText(OWN_PENSION.input), { target: { value: "400" } });
    // 2,400 more a year is 3,000 with the top-up. Higher rate relief gives 600 back:
    // -2,400 + 600 = -1,800 a year, -150 a month. 3,000 / 12 = 250, and 250 - 150 = 100.
    const text = zone().textContent;
    expect(text).toContain("-£150");
    expect(text).toContain("£250");
    expect(text).toContain(
      "Covered by the provider's top-up and any extra tax relief: £100 a month.",
    );
    expect(text).toContain("That makes £500 a month with it.");
    expect(text).not.toMatch(/employer|National Insurance relief/i);
    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(zone().textContent).not.toContain("-£150");
  });

  it("says why nothing changes when both payments are above the income", () => {
    render(<Harness annualSalary={1000} />);
    openZone();
    fireEvent.change(screen.getByLabelText(OWN_PENSION.input), { target: { value: "400" } });
    expect(zone().textContent).toContain("No change");
    expect(zone().textContent).toContain(
      "Payments above your income, with the top-up, are left out of this estimate.",
    );
  });

  it("asks for the income when none is saved", () => {
    render(<Harness hasIncome={false} />);
    expect(zone().textContent).toContain("Add your income in");
    expect(within(zone()).getByRole("link").getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
    expect(screen.queryByRole("button", { name: OWN_PENSION.show })).toBeNull();
  });
});

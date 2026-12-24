import { emptyPlanDraft, planPay } from "@flump/finance-engine/plans";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanNewPay } from "./PlanNewPay";

const PROFILE = {
  annualSalary: 36_000,
  employmentType: "employed" as const,
  isSalarySacrifice: false,
  pensionPercent: 0,
};
const show = (profile: Parameters<typeof planPay>[0]) => {
  const pay = planPay(profile, new Date("2027-01-15T12:00:00Z"));
  const draft = emptyPlanDraft("newPay", pay);
  if (draft.starter !== "newPay") {
    throw new Error("The wrong form opened.");
  }
  render(
    <MemoryRouter>
      <PlanNewPay
        hasNotice
        draft={{ ...draft, by: "salary", salary: 28_800 }}
        pay={pay}
        wrong={[]}
        onDraft={vi.fn()}
      />
    </MemoryRouter>,
  );
  return screen.getByTestId("plan-new-pay-result").textContent;
};

describe("PlanNewPay", () => {
  it("says what it took as read when an answer is not saved", () => {
    expect(show(PROFILE)).toMatch(/Assuming England, .* rates\. Assuming no student loan\./);
  });

  it("says nothing of the kind when every answer is saved", () => {
    expect(show({ ...PROFILE, taxRegion: "ENGLAND", studentLoanPlans: [] })).not.toContain(
      "Assuming",
    );
  });
});

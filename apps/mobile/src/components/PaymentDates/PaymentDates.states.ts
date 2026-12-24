import { selfAssessmentPaymentPlans } from "@flump/finance-engine/self-assessment";
import type { PaymentDatesProps } from "./PaymentDates";

const plansFor = (bill: number, taxAtSource?: number): PaymentDatesProps => {
  const plans = selfAssessmentPaymentPlans(bill, "2026/27", taxAtSource);
  if (!plans) {
    throw new Error("No plan for that bill");
  }
  return { plans, taxYear: "2026/27" };
};

export const paymentDatesStates = {
  withPaymentsOnAccount: plansFor(2712),
  underThreshold: plansFor(640),
  takenAtSource: plansFor(1200, 6000),
} satisfies Record<string, PaymentDatesProps>;

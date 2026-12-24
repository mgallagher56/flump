import type { PlanLineProps } from "./PlanLine";

export const planLineStates = {
  plain: { label: "Rent", figure: "£950" },
  withNote: { label: "Car insurance", figure: "£600", note: "Bills" },
  strong: { label: "Going out", figure: "£25,860", strong: true },
} satisfies Record<string, PlanLineProps>;

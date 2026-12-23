import { holdingsDetails } from "~/features/snapshot/fixtures";

/** Example months over three calendar years, with a gap in 2025. This year has two so far. */
const YEARS_MONTHS = [
  "2024-09",
  "2024-10",
  "2024-12",
  "2025-02",
  "2025-05",
  "2025-06",
  "2025-09",
  "2025-12",
  "2026-01",
  "2026-02",
];

export const YEARS_DETAILS = holdingsDetails(YEARS_MONTHS);
export const YEARS_NOW = "2026-02";
export const COUNT_ALL = { countProperty: true, countStudentLoan: true, countPension: true };

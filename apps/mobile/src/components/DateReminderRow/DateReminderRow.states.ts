import type { DateReminderRowProps } from "./DateReminderRow";

const calls = { onToggle: () => undefined, onLead: () => undefined };
const now = new Date(2026, 11, 22, 12);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const dateReminderRowStates = {
  off: {
    kind: "fixedRate",
    lead: null,
    dates: [{ kind: "fixedRate", date: "2027-03-31" }],
    now,
    ...calls,
  },
  on: {
    kind: "fixedRate",
    lead: "1m",
    dates: [{ kind: "fixedRate", date: "2027-03-31" }],
    now,
    ...calls,
  },
  passed: {
    kind: "zeroPercent",
    lead: "6m",
    dates: [
      { kind: "zeroPercent", date: "2027-02-10" },
      { kind: "zeroPercent", date: "2027-09-01" },
    ],
    now,
    ...calls,
  },
  noDate: { kind: "zeroPercent", lead: "1m", dates: [], now, ...calls },
  business: {
    kind: "business",
    lead: "1w",
    dates: [{ kind: "business", date: "2027-01-04" }],
    now,
    ...calls,
  },
  unread: { kind: "business", lead: "1w", dates: null, now, ...calls },
  selfAssessment: {
    kind: "selfAssessment",
    lead: "2w",
    dates: [
      { kind: "selfAssessment", date: "2027-01-31", payment: "january", taxYear: "2025/26" },
      { kind: "selfAssessment", date: "2027-07-31", payment: "july" },
    ],
    now,
    ...calls,
  },
  saving: { kind: "fixedRate", lead: null, dates: [], now, busy: true, ...calls },
} satisfies Record<string, DateReminderRowProps>;

/**
 * The hours log's words on web (take-home page). The phone keeps the same words in
 * apps/mobile/src/copy/pay.ts; payCopyParity.test.tsx checks the two match.
 */
export const HOURS_LOG = {
  title: "Hours you worked",
  description:
    "Log the hours you work each week or month. Your pay uses the average of the last 13 weeks you logged.",
  kindLabel: "Log hours for",
  firstDay: "First day",
  month: "Month",
  hoursWorked: "Hours worked",
  add: "Log hours",
  show: "Show logged hours",
  remove: "Remove",
  dayProblem: "Enter the first day of the week.",
  weekNotEnded: "Pick a week that has ended. Log hours once the week is over.",
  hoursProblem: "Enter hours worked.",
  loadFailed: "Your logged hours did not load. Try again later.",
  overlap: "These dates overlap hours you already logged.",
  saveFailed: "Your hours were not saved. Try again.",
  removeFailed: "Those hours were not removed. Try again.",
  /** Said once a save or a remove went through, as the paid-off-by month's "Month saved.". */
  logged: "Hours logged.",
  removed: "Hours removed.",
  removeMessage: "Your pay will be worked out again from the hours left in your log.",
  removeConfirm: "Remove hours",
  needsConnection: "Logging hours needs a connection.",
} as const;

export const HOURS_KIND_OPTIONS = [
  { value: "week", label: "A week" },
  { value: "month", label: "A month" },
] as const;

/** Hours as the log shows them: "1 hour", "7.5 hours". */
export const hoursText = (hours: number) =>
  `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(hours)} ${hours === 1 ? "hour" : "hours"}`;

/** What the pay figures read, in one sentence with one figure. */
export function hoursLogSummaryText(
  loggedHoursAWeek: number | null,
  usualHoursAWeek: number | null,
): string {
  if (loggedHoursAWeek !== null) {
    return `Your pay is worked out from ${hoursText(loggedHoursAWeek)} a week, the average of the hours you logged.`;
  }
  if (usualHoursAWeek !== null) {
    return `Your pay is worked out from your usual ${hoursText(usualHoursAWeek)} a week until you log some hours.`;
  }
  return "Log your hours to see your pay.";
}

/** The over-the-limit hours error: a stretch holds at most 24 hours for each of its days. */
export const hoursOverProblem = (max: number) => `Enter hours worked between 0 and ${max}.`;

/** The remove button's name ("Remove hours for 7 Dec to 13 Dec 2026"). */
export const removeHoursLabel = (name: string) => `Remove hours for ${name}`;

/** The remove confirmation's title. */
export const removeHoursTitle = (name: string) => `Remove hours for ${name}?`;

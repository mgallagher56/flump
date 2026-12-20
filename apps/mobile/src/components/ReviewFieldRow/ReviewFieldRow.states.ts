import type { ReviewFieldRowProps } from "./ReviewFieldRow";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const reviewFieldRowStates = {
  edit: { label: "Hours worked", now: "3", after: "4" },
  add: { label: "Hourly rate", after: "£45.00", afterLabel: "Value" },
  remove: { label: "Work description", now: "Website changes" },
  notSet: { label: "Notes", now: "Not set", after: "Paid by bank transfer" },
  longText: {
    label: "Business address",
    now: "12 Mill Lane, Great Wakering Upon The Marsh, Essex, SS3 0AA",
    after: "Unit 4, The Old Brewery Yard, Great Wakering Upon The Marsh, Essex, SS3 0AB",
  },
  entries: {
    label: "Work log entries",
    after: "5 April 2027: Website changes\n6 April 2027: Training day",
    afterLabel: "Value",
  },
} satisfies Record<string, ReviewFieldRowProps>;

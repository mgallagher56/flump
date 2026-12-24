export const BUDGET_SHARE_DESCRIPTION =
  "Your share of a joint line, 1 to 99. Absent or null for a sole line, and for a line linked to take-home pay or an account, which takes its share from there.";

export const START_MONTH =
  "The first month the line counts, in full. Null: it has always been there.";
export const END_MONTH = "The last month the line counts, in full. Null: no end.";
export const AMOUNT_CHANGES =
  "New amounts from later months on, in the line's own frequency. `amount` counts until the first of them. None on a linked line, which reads its amount from the saved fact.";

export const DUE_MONTHS =
  "The calendar months a yearly line is paid in, 1 (January) to 12, in order: it is paid in equal parts, one in each. Empty: not said. Only on a yearly line that is not linked.";
export const ONE_OFF =
  "True when the line happens once: `amount` is the whole cost, set aside evenly from `startMonth` and due in `endMonth`, and `frequency` is annual.";

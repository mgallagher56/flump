/**
 * The one place Breathing room (the engine's `monthsOfCover`) is put into words, for the web app,
 * the marketing previews and any AI tool text, so they all read the same. Nothing here works a
 * figure out.
 *
 * Owner rulings: "About 1.5 months" style under a year (15 November 2026); from 12 months, whole
 * years and months, "1 year", "1 year 1 month" (18 November 2026); the whole months round down
 * (fable-decider and owner, 27 November 2026, DECISIONS.md D9), superseding 18 November's half up.
 *
 * Under a year the figure shows to the nearest half month, halves rounding up (owner, 4 December
 * 2026): 4.3 reads "About 4.5 months", 4.47 "About 4.5 months", 4.8 "About 5 months", 4.2 "About 4
 * months". The stored figure keeps one decimal place (half up), and rounding that to the nearest
 * half gives the same answer as rounding the raw ratio, because no raw value inside a tenth sits
 * either side of a quarter. Two edges:
 * - Above 0 but under a quarter of a month (0.1 or 0.2 stored) reads "Less than 0.5 months", never
 *   "About 0 months", which would say there is nothing to draw on. Exactly 0 stays "About 0 months".
 * - A figure that rounds to 12 or more (11.75 up) takes the year form: "About 1 year".
 * From 12 the year form takes the whole months below the one-decimal figure (D9, 27 November
 * 2026): 12.5 is "1 year", 16.47 (16.5) is "1 year 4 months", 23.6 is "1 year 11 months". Above
 * 120 months the cap reads "More than 10 years". "About" stays in front: it is still an estimate.
 */

/** Months above which the figure reads "More than N years". */
export const BREATHING_ROOM_CAP_MONTHS = 120;

export interface BreathingRoomWording {
  /** "About", "More than" above the cap, or "Less than" under a quarter of a month. */
  leadIn: "About" | "More than" | "Less than";
  /** "1.5 months", "1 month", "0.5 months", "1 year 1 month", "10 years". */
  figure: string;
}

const oneDecimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** "1 year", "1 year 1 month", "2 years 3 months": never "0 months". */
const yearsAndMonths = (wholeMonths: number): string => {
  const years = Math.floor(wholeMonths / 12);
  const months = wholeMonths % 12;
  const yearPart = plural(years, "year", "years");
  return months === 0 ? yearPart : `${yearPart} ${plural(months, "month", "months")}`;
};

/** True for a figure that can be worded: a finite number. */
const isKnown = (months: number | null | undefined): months is number =>
  typeof months === "number" && Number.isFinite(months);

/**
 * The months as read: under a year the one-decimal figure to the nearest half, halves up (4.3 is
 * 4.5, 4.8 is 5); from a year the whole months the year form shows (14.6 is 14, "1 year 2
 * months"). For a difference between two shown figures, so it matches what is read up to the cap.
 */
export function breathingRoomShownMonths(months: number): number {
  const tenths = Math.round(Math.max(0, months) * 10) / 10;
  const halves = Math.round(tenths * 2) / 2;
  return halves < 12 ? halves : Math.max(12, Math.floor(tenths));
}

/** The lead-in and the figure, or null when the figure is not known. */
export function describeBreathingRoom(
  months: number | null | undefined,
): BreathingRoomWording | null {
  if (!isKnown(months)) {
    return null;
  }
  if (months > BREATHING_ROOM_CAP_MONTHS) {
    return {
      leadIn: "More than",
      figure: plural(Math.floor(months / 12), "year", "years"),
    };
  }
  const value = Math.max(0, months);
  const tenths = Math.round(value * 10) / 10;
  if (tenths > 0 && tenths < 0.25) {
    return { leadIn: "Less than", figure: "0.5 months" };
  }
  const halves = Math.round(tenths * 2) / 2;
  if (halves < 12) {
    // The plural follows the figure as shown, so 1.2 reads "1 month", not "1 months".
    const shown = oneDecimal.format(halves);
    return { leadIn: "About", figure: `${shown} ${shown === "1" ? "month" : "months"}` };
  }
  // Whole months below the one-decimal figure: never rounded up a second time (16.47 is 16.5, and
  // half up again would read 17 months). 11.75 to 11.9 round to 12, so they read "1 year".
  return { leadIn: "About", figure: yearsAndMonths(Math.max(12, Math.floor(tenths))) };
}

/**
 * The figure alone: "1.5 months", "1 year 1 month", "10+ years" above the cap, "under 0.5 months"
 * under a quarter of a month, or "Not set".
 */
export function formatBreathingRoomFigure(months: number | null | undefined): string {
  const wording = describeBreathingRoom(months);
  // describeBreathingRoom is null exactly when the months are not known, so the second test
  // never differs from the first: it only lets TypeScript see `months` as a number below.
  if (!wording || !isKnown(months)) {
    return "Not set";
  }
  if (wording.leadIn === "More than") {
    return `${Math.floor(months / 12)}+ years`;
  }
  if (wording.leadIn === "Less than") {
    // Lower case: the figure alone mostly sits inside a sentence ("Savings cover under 0.5 months").
    return `under ${wording.figure}`;
  }
  return wording.figure;
}

/**
 * As a value: "About 1.5 months", "About 1 year 1 month", "More than 10 years", "Less than 0.5
 * months", or "Not set".
 */
export function breathingRoomValue(months: number | null | undefined): string {
  const wording = describeBreathingRoom(months);
  return wording ? `${wording.leadIn} ${wording.figure}` : "Not set";
}

/** Inside a sentence: "about 1.5 months", "more than 10 years", or "not set". */
export function breathingRoomPhrase(months: number | null | undefined): string {
  const value = breathingRoomValue(months);
  return value.charAt(0).toLowerCase() + value.slice(1);
}

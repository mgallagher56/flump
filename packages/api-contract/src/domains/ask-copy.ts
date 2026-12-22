import type { AskFallbackReason, AskStatusResponse } from "./ask.js";

/**
 * The words of "Ask about this page" (in-app AI questions, design 19 December 2026, "Inside the ?
 * page help") and the Settings switch. One home for web and the phone app, as `PAGE_HELP_COPY`,
 * so both apps and their tests say the same.
 */
export const ASK_COPY = {
  heading: "Ask about this page",
  writtenBy: "Written by AI from your figures.",
  writing: "Writing your answer",
  questionsLabel: "Questions",
  offline: "Needs a connection",
  answerFooter:
    "Written by AI from your figures. These are general ideas, not advice. What you change is up to you.",
  /** The summary of the figures the model was given; every amount in it is the rounded one. */
  sentHeading: "What was sent, amounts rounded",
  askAnother: "Ask another",
  /**
   * No answer, by why (the backend's fallback reasons and the call's own failures). A fallback
   * never counts against the month's questions on the backend, so those lines say nothing was
   * used; a timeout or a lost connection cannot know whether the backend finished, so it does not.
   */
  failed: {
    fallback: "We could not write an answer. Nothing was used. Try again.",
    busy: "We could not write an answer just now. Nothing was used. Try again in a few minutes.",
    dailyLimit: "We could not answer more questions today. Nothing was used. Try again tomorrow.",
    rateLimited: "We could not ask that just now. Nothing was used. Try again in a minute.",
    noReply: "We could not get an answer. Try again.",
    sessionEnded: "Your session has ended. Sign in again to ask.",
  },
  missingGeneric: "Add the figures this question needs to get this answer.",
  /**
   * The backend refused with 409 `ai_data_access_required`: a set this question reads is not
   * shared in Connect AI's "What AI can use" (AI data access, owner 20 Dec 2026).
   */
  dataAccessRequired:
    'This question needs figures you have not shared with AI, which can include the pay, housing, accounts and debts in your budget. You can share them in Connect AI, under "What AI can use".',
  plusLink: "See Flump Plus",
  consent: {
    heading: "Turn on AI answers",
    whatLabel: "What is sent",
    what: "The figures on this page, rounded, and Flump's own labels. Never your name, account names, notes or anything you typed.",
    whoLabel: "Who to",
    who: "Anthropic, which runs Claude, in the US. Not used to train AI. Deleted within 30 days, unless the law or Anthropic's safety rules need it kept longer.",
    turnOn: "Turn on AI answers",
    notNow: "Not now",
    failed: "We could not turn on AI answers. Nothing has changed. Try again.",
  },
} as const;

/**
 * Settings' "AI answers" switch (web's privacy choices, the phone's Data page): the same opt-in
 * the page help's consent step turns on. Turning it off deletes every saved answer, and says so.
 */
export const AI_ANSWERS_COPY = {
  label: "AI answers",
  hintOn:
    "Answers to Flump's questions on a page are written by AI from your figures. Turning this off deletes your saved answers.",
  hintOff:
    "Lets you ask Flump's questions on a page. The figures on that page are sent, rounded, to Anthropic, which runs Claude.",
  turnedOff: "AI answers turned off. Your saved answers were deleted.",
  turnedOn: "AI answers turned on.",
  failed: "We could not save this choice. Nothing has changed. Try again.",
  /** Turning on needs at least one set shared in "What AI can use" (409 `ai_data_access_required`). */
  dataAccessRequired:
    'Share something with AI first. You can choose what in Connect AI, under "What AI can use". Nothing has changed.',
} as const;

/** The line for a fallback answer, by its reason (see `ASK_COPY.failed`). */
export function fallbackLine(reason: AskFallbackReason): string {
  switch (reason) {
    case "busy":
      return ASK_COPY.failed.busy;
    case "limit":
      return ASK_COPY.failed.dailyLimit;
    case "check_failed":
    case "refused":
    case "error":
      return ASK_COPY.failed.fallback;
  }
}

const RESET_DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** "1 January" from an ISO date (`YYYY-MM-DD`), read as a calendar date, not a moment. */
export function formatResetDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return RESET_DAY.format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)));
}

/** Questions left this month, never below zero. */
export function questionsLeft(status: Pick<AskStatusResponse, "used" | "limit">): number {
  return Math.max(0, status.limit - status.used);
}

/**
 * The one line under the questions: "Written by AI from your figures. 2 of 3 left this month."
 * With the allowance unknown (the status could not be read), the first sentence alone.
 */
export function allowanceLine(left: number | null, limit: number | null): string {
  if (left === null || limit === null) {
    return ASK_COPY.writtenBy;
  }
  return `${ASK_COPY.writtenBy} ${left} of ${limit} left this month.`;
}

/** "You've used your 3 questions this month. They reset on 1 January." */
export function limitLine(limit: number | null, resetsOn: string): string {
  const used =
    limit === null
      ? "You've used your questions"
      : `You've used your ${limit} ${limit === 1 ? "question" : "questions"}`;
  return `${used} this month. They reset on ${formatResetDay(resetsOn)}.`;
}

/** The pages a missing figure is added on. Each app maps it to its own route. */
export type AskMissingPage = "budget";

interface MissingPlace {
  /** The figure, as it reads after "Add your". */
  figure: string;
  /** Where it is edited. */
  page: AskMissingPage;
  /** The link's words. */
  linkLabel: string;
}

const BUDGET = { page: "budget", linkLabel: "Open Budget" } as const;

/**
 * Where each missing fact (finance-engine `AskMissing`) is added. Both ideas questions read the
 * budget, so only its facts are placed. A key not listed here gets the generic line with no link.
 */
const MISSING_PLACES = {
  budget: { figure: "budget", ...BUDGET },
  budgetIncome: { figure: "income to your budget", ...BUDGET },
  budgetEssentials: { figure: "Essential budget lines", ...BUDGET },
} satisfies Readonly<Record<string, MissingPlace>>;
/** Whether Flump knows where a missing fact is added; a key the backend adds later is not. */
const isPlacedKey = (key: string): key is keyof typeof MISSING_PLACES =>
  Object.hasOwn(MISSING_PLACES, key);

export interface MissingLine {
  text: string;
  link: { page: AskMissingPage; label: string } | null;
}

/** "Add your salary to get this answer", with a link to where the first missing figure is edited. */
export function missingLine(missing: ReadonlyArray<string>): MissingLine {
  const known = missing.find(isPlacedKey);
  const first: MissingPlace | undefined = known === undefined ? undefined : MISSING_PLACES[known];
  if (!first) {
    return { text: ASK_COPY.missingGeneric, link: null };
  }
  return {
    text: `Add your ${first.figure} to get this answer.`,
    link: { page: first.page, label: first.linkLabel },
  };
}

/** The fixed names of the figure slots (finance-engine budget pack), for "What was sent". */
const SLOT_LABELS = {
  income: "Income",
  going_out: "Going out",
  essentials: "Essentials",
  not_essential: "Not marked Essential",
  savings: "Savings",
  short_by: "Short by",
  left_over: "Left over",
} satisfies Readonly<Record<string, string>>;
const isFixedSlot = (slot: string): slot is keyof typeof SLOT_LABELS =>
  Object.hasOwn(SLOT_LABELS, slot);

const NUMBERED_SLOTS: ReadonlyArray<[RegExp, string]> = [
  [/^category_(\d+)_monthly$/, "Budget category"],
  [/^line_(\d+)_monthly$/, "Budget line"],
];

/**
 * A figure slot's name in "What was sent". Numbered slots keep Flump's own neutral name (the
 * person's own names are never sent); an id this list does not know reads as words.
 */
export function slotLabel(slot: string): string {
  if (isFixedSlot(slot)) {
    return SLOT_LABELS[slot];
  }
  for (const [pattern, name] of NUMBERED_SLOTS) {
    const match = pattern.exec(slot);
    if (match) {
      return `${name} ${match[1]}`;
    }
  }
  const words = slot.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

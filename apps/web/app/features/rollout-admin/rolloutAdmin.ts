import { FEATURE_NAME, FEATURE_REVIEW_STEPS, FEATURE_STATES } from "@flump/api-contract";
import type {
  AdminFeatureDto,
  FeatureKey,
  FeatureReviewDto,
  FeatureReviewStep,
  FeatureState,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import type { ReactNode } from "react";

export interface SignInAgain {
  message: string;
  action: ReactNode;
}

/** The rollout page route, whose action sets a state and keeps the review records. */
export const ROLLOUT_ACTION = "/app/features";

/** The start of the key of each row's own state fetcher; the area's key follows. */
export const STATE_FETCHER_PREFIX = "rollout-state-";

export const STATE_LABEL: Readonly<Record<FeatureState, string>> = {
  off: "Off",
  testers: "Testers",
  on: "On",
};

export const STATE_OPTIONS: ReadonlyArray<{ value: FeatureState; label: string }> =
  FEATURE_STATES.map((state) => ({ value: state, label: STATE_LABEL[state] }));

/** The review gate's steps, in the order the checklist shows them. */
export const STEP_LABEL: Readonly<Record<FeatureReviewStep, string>> = {
  walkThrough: "Walk-through on web and phone",
  automatedTests: "Automated tests green",
  accessibility: "Accessibility check",
  copy: "Copy check",
  signOff: "Tax or legal wording signed off (where it applies)",
  phoneOffline: "Offline use and updates checked on a real phone",
  testerWeek: "Two testers for a week and no blocking bugs",
};

export const STEP_OPTIONS: ReadonlyArray<{ value: FeatureReviewStep; label: string }> =
  FEATURE_REVIEW_STEPS.map((step) => ({ value: step, label: STEP_LABEL[step] }));

/** The steps with no review record yet, in checklist order. */
export function missingSteps(
  reviews: ReadonlyArray<Pick<FeatureReviewDto, "step">>,
): Array<FeatureReviewStep> {
  const recorded = new Set(reviews.map((review) => review.step));
  return FEATURE_REVIEW_STEPS.filter((step) => !recorded.has(step));
}

/** The filter's choices: every area, or the areas in one state. */
export type StateFilter = FeatureState | "all";

/** The words typed in the search are all in the area's name, in any order and any case. */
export function matchesSearch(key: FeatureKey, search: string): boolean {
  const name = FEATURE_NAME[key].toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => name.includes(word));
}

/**
 * True when the change reaches people who are not testers: an area is switched on for everyone, or
 * taken away from everyone. Such a change is confirmed first; every other one saves at once.
 */
export function changesForEveryone(
  features: ReadonlyArray<Pick<AdminFeatureDto, "state">>,
  to: FeatureState,
): boolean {
  return features.some(({ state }) => state !== to && (state === "on" || to === "on"));
}

/** "1 area", "3 areas". */
export function countAreas(count: number): string {
  return count === 1 ? "1 area" : `${count} areas`;
}

const NAMES = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** "Budget, Debt and Pension", in the order given. */
export function nameAreas(keys: ReadonlyArray<FeatureKey>): string {
  return NAMES.format(keys.map((key) => FEATURE_NAME[key]));
}

/** One area in a change to several: its key and the version the page read, when a state is saved. */
export interface StateChange {
  key: FeatureKey;
  version: string | null;
}

/** The version the page read: an area with no saved state has none. */
export function versionOf(feature: Pick<AdminFeatureDto, "saved" | "updatedAt">): string | null {
  return feature.saved ? feature.updatedAt : null;
}

/** What the action answers after changing several areas: some can be saved and others not. */
export interface BulkStateResult {
  intent: "setStates";
  success: boolean;
  state: FeatureState;
  changed: Array<FeatureKey>;
  notChanged: Array<FeatureKey>;
  /** Why the areas in `notChanged` were not saved, when there are any. */
  error?: string;
  /** Every one of them was changed somewhere else since the page read it. */
  conflict?: boolean;
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * 4 Dec 2026, for a YYYY-MM-DD date (that calendar day) or a full timestamp (its UK calendar day,
 * so a server and browser agree and a change just after midnight in summer shows the right day).
 */
export function formatRolloutDate(value: string): string {
  const calendar = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ukDayOf(value);
  const date = calendar ? new Date(`${calendar}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? DATE.format(date) : value;
}

/** The UK calendar day of a timestamp, or null when it is not one. */
function ukDayOf(value: string): string | null {
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : getUkCalendarDate(at);
}

import type {
  ViewAccessDto,
  ViewAccessFiguresDto,
  ViewAccessKind,
  ViewAccessListResponse,
  ViewAccessMonths,
  ViewAccessPartKey,
} from "@flump/api-contract";
import type { ViewJoinProblem } from "@flump/copy/viewAccess";

/** The giver's page, which is also where a "Sign in again" round trip comes back to. */
export { VIEW_ACCESS_GIVE_PATH, VIEW_JOIN_PATH } from "~/features/sign-in/returnPaths";

/** Settings, Data: who can look, and the way to stop it. */
export const VIEW_ACCESS_SETTINGS_PATH = "/app/settings?tab=data#settings-view-access";

/** The viewer's side: everyone who shares with them, and one person's figures. */
export const VIEW_LIST_PATH = "/view";

export const changeAccessPath = (id: string): string =>
  `/app/view-access/${encodeURIComponent(id)}`;
export const viewedPath = (id: string): string => `/view/${encodeURIComponent(id)}`;

export const VIEW_ACCESS_INTENT = {
  preview: "view-access-preview",
  give: "view-access-give",
  save: "view-access-save",
  stop: "view-access-stop",
  leave: "view-access-leave",
} as const;

/** The form field that says which link the person read about. Never the token. */
export const VIEW_JOIN_MARK_FIELD = "link";

/** What is ticked. */
export interface ViewAccessTicks {
  parts: Array<ViewAccessPartKey>;
  taxYears: Array<string>;
}

/** The form's choices, apart from the email address. A null end keeps the day an access has. */
export interface ViewAccessChoices extends ViewAccessTicks {
  kind: ViewAccessKind | null;
  months: ViewAccessMonths | null;
}

/** One choice of when access ends, with the day it would be. */
export interface ViewAccessEnd {
  months: ViewAccessMonths;
  endsOn: string;
}

/** What the action could not do, as its own kind when the page answers it with more than words. */
export type ViewAccessProblem = "recent-login" | "nothing-left" | "other";

export type ViewAccessActionData =
  | { ok: true; done: "preview"; figures: ViewAccessFiguresDto; figuresOn: string }
  | { ok: true; done: "given"; access: ViewAccessDto; link: string }
  | { ok: true; done: "saved" | "left" }
  | { ok: true; done: "stopped"; id: string }
  | { ok: false; problem: ViewAccessProblem; error: string };

/** The giver's list for Settings, or null when it could not be read. */
export type ViewAccessState = ViewAccessListResponse | null;

/** Whether a link can be opened, or why not. */
export type ViewJoinOutcome = "ready" | ViewJoinProblem;

const without = <T>(all: ReadonlyArray<T>, some: ReadonlyArray<T>) =>
  all.filter((item) => !some.includes(item));

/** What was added to a set of ticks, and what was taken away. */
export interface ViewAccessTickChange {
  add: ViewAccessTicks;
  remove: ViewAccessTicks;
}

export const NO_TICKS: ViewAccessTicks = { parts: [], taxYears: [] };

const applied = <T>(all: ReadonlyArray<T>, added: ReadonlyArray<T>, removed: ReadonlyArray<T>) => [
  ...new Set([...without(all, removed), ...added]),
];

/** The ticks of an access as it is now, with a change made to an earlier reading of it. */
export function applyTickChange(
  now: ViewAccessTicks,
  { add, remove }: ViewAccessTickChange,
): ViewAccessTicks {
  return {
    parts: applied(now.parts, add.parts, remove.parts),
    taxYears: applied(now.taxYears, add.taxYears, remove.taxYears),
  };
}

/** What changed between an access and the ticks now, sent as only what to add and remove. */
export function ticksChanged(from: ViewAccessTicks, to: ViewAccessTicks): ViewAccessTickChange {
  return {
    add: {
      parts: without(to.parts, from.parts),
      taxYears: without(to.taxYears, from.taxYears),
    },
    remove: {
      parts: without(from.parts, to.parts),
      taxYears: without(from.taxYears, to.taxYears),
    },
  };
}

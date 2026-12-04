import { createContext, useContext } from "react";
import type { SavedFigures } from "../data/offlineCache";

/**
 * What the signed-in shell gives every tab and page (E12 S4): whether the session was restored
 * without reaching Flump, the way to sign out (which asks first), Try again, and the two websites.
 * `SessionGate` provides it while someone is signed in.
 */
export interface Shell {
  readonly offline: boolean;
  /**
   * Offline, the saved figures' oldest time (E12 S7), or null when there are none to show: the
   * screens that read data then show `Offline`.
   */
  readonly saved?: SavedFigures | null;
  /**
   * Whether a figure saved at this time may still show offline (7 days, the clock not turned back):
   * for a page that judges its own optional read (the retirement plan). Absent with no cache.
   */
  readonly isSavedFresh?: (savedAt: number) => boolean;
  /** Offline, the saved figures are still being read. */
  readonly restoringSaved?: boolean;
  /** A quiet reconnect from the saved figures' Try again is running. */
  readonly checking?: boolean;
  /** Offline with saved figures: a quiet reconnect, the figures staying on screen. */
  tryAgainQuietly?: () => void;
  signOut: () => void;
  retry: () => void;
  readonly marketingOrigin: string;
  readonly webAppOrigin: string | null;
}

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) {
    throw new Error("useShell is for screens inside the signed-in shell (SessionGate).");
  }
  return shell;
}

/** A link to the website: where it goes, and whether that is the page itself. */
export interface WebLink {
  readonly url: string;
  /** False when this build has no web app address and the link goes to the marketing home page. */
  readonly exact: boolean;
}

/**
 * The same page on the website. Without the web app's address in this build, the marketing site's
 * home page, rather than a page that may not exist there; `exact` says which, so the button can say
 * truthfully where it goes.
 */
export const webLink = (
  shell: Pick<Shell, "marketingOrigin" | "webAppOrigin">,
  route: string,
): WebLink =>
  shell.webAppOrigin
    ? { url: `${shell.webAppOrigin}${route}`, exact: true }
    : { url: shell.marketingOrigin, exact: false };

/** Web's onboarding, where a person with no profile yet sets up. */
export const SET_UP_WEB_ROUTE = "/app/onboarding";

/** The app's own net worth choices: Settings, Profile, opened at the group (E12 S9). */
export const NET_WORTH_SETTINGS_ROUTE = "/settings/profile?focus=net-worth";
/** Web's Profile settings, where the rest of the profile is changed (E12 S9). */
export const PROFILE_SETTINGS_WEB_ROUTE = "/app/profile?tab=profile";
/** Web's salary settings, where the salary behind take-home pay is added (web's "Add your salary"). */
export const SALARY_WEB_ROUTE = "/app/profile#settings-age-and-pay";
/** Web's Security settings, where the password is changed: the app never takes one (E12 S9). */
export const SECURITY_SETTINGS_WEB_ROUTE = "/app/profile?tab=security";
/** Web's budget page, where a budget and its spending are added until the app has it (S10). */
export const BUDGET_WEB_ROUTE = "/app/budget";
/** Web's net worth history, where earlier months are added until the app can (S8). */
export const NET_WORTH_HISTORY_WEB_ROUTE = "/app/accounts/history";
/**
 * Web's mortgage page. The app has its own since S11; the website's is linked for what the app
 * does not have yet: the buy to let properties and their yields (S13), and the budget's housing row.
 */
export const MORTGAGE_WEB_ROUTE = "/app/mortgage";
/**
 * Web's debts page. The app has its own since S11 (not S12, as this said); the website's is linked
 * for the UK debt calculators, which the app does not have.
 */
export const DEBTS_WEB_ROUTE = "/app/debt";
/**
 * Web's Take-home pay page. The app has its own Pay tab since S13; the website's is linked for "The
 * next £1,000", which the app does not have until S14.
 */
export const TAKE_HOME_WEB_ROUTE = "/app/take-home";
/**
 * Web's Pension page, where the pay details sheet sends the employer's contribution and whether
 * the employer adds its National Insurance until the app has its own (S12).
 */
export const PAY_PENSION_WEB_ROUTE = "/app/pension";
/**
 * Web's Self Assessment list page on a tax year (S13; web's `selfAssessmentPath`). What the app
 * does not have yet is there: "Year by year", "Figures to check", "Copy from last year", deleting
 * a whole year's records, receipts and linking a record to an account.
 */
export const selfAssessmentWebRoute = (yearParam: string) =>
  `/app/self-assessment?year=${yearParam}`;
/**
 * The allowance comparison ("Expenses and the trading allowance"): web's income source page on a
 * tax year (web's `sourcePagePath`).
 */
export const saAllowanceComparisonWebRoute = (source: string, yearParam: string) =>
  `/app/self-assessment/${source}?year=${yearParam}`;

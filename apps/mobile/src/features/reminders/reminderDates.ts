import type { FeatureKey } from "@flump/api-contract";
import {
  DATE_REMINDER_KINDS,
  hasReminderAccount,
  reminderDatesAhead,
} from "@flump/finance-engine/date-reminders";
import type {
  DateReminderKind,
  ReminderAccount,
  ReminderDate,
} from "@flump/finance-engine/date-reminders";
import { isPageShown } from "../../navigation/pageSwitches";

export interface ReminderFacts {
  accounts: ReadonlyArray<ReminderAccount>;
  enabledPages: ReadonlyArray<string> | null | undefined;
  country: string | null | undefined;
  features: ReadonlyArray<FeatureKey>;
  /** The UK date, "YYYY-MM-DD". */
  today: string;
}

/** The page a kind's date is shown on, which its reminder opens. */
const KIND_PAGE = {
  fixedRate: "mortgage",
  zeroPercent: "debt",
  selfAssessment: "tax",
} as const satisfies Record<DateReminderKind, string>;

/**
 * The kinds offered to this person, each with its dates ahead: only while Date reminders is open to
 * them (`dateReminders`, off to start with) and the page the date is on shows for them. A mortgage
 * or card kind needs an account of that type. Self Assessment is closed outside the UK, so its
 * payment dates are too.
 */
export function reminderKinds(
  facts: ReminderFacts,
): Array<{ kind: DateReminderKind; dates: Array<ReminderDate> }> {
  if (!facts.features.includes("dateReminders")) {
    return [];
  }
  return DATE_REMINDER_KINDS.filter(
    (kind) =>
      isPageShown(facts.enabledPages, KIND_PAGE[kind], facts) &&
      (kind === "selfAssessment" || hasReminderAccount(kind, facts.accounts)),
  ).map((kind) => ({ kind, dates: reminderDatesAhead(kind, facts.accounts, facts.today) }));
}

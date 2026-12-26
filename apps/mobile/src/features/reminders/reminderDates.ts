import type { BusinessDateDto, FeatureKey } from "@flump/api-contract";
import {
  businessReminderDatesAhead,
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
  businessDates: ReadonlyArray<BusinessDateDto> | null;
  /** The UK date, "YYYY-MM-DD". */
  today: string;
}

/** The page a kind's date is shown on, which its reminder opens. */
const KIND_PAGE = {
  fixedRate: "mortgage",
  zeroPercent: "debt",
  selfAssessment: "tax",
  business: "business",
} as const satisfies Record<DateReminderKind, string>;

export const readsBusiness = (
  facts: Pick<ReminderFacts, "enabledPages" | "country" | "features">,
): boolean =>
  facts.features.includes("dateReminders") &&
  isPageShown(facts.enabledPages, KIND_PAGE.business, facts);

function hasSource(kind: DateReminderKind, facts: ReminderFacts): boolean {
  switch (kind) {
    case "selfAssessment":
      return true;
    case "business":
      return facts.businessDates !== null;
    default:
      return hasReminderAccount(kind, facts.accounts);
  }
}

/**
 * The kinds offered to this person, each with its dates ahead: only while Date reminders is open to
 * them (`dateReminders`, off to start with) and the page the date is on shows for them. A mortgage
 * or card kind needs an account of that type, and the business kind a business. Self Assessment is closed outside the UK, so its
 * payment dates are too.
 */
export function reminderKinds(
  facts: ReminderFacts,
): Array<{ kind: DateReminderKind; dates: Array<ReminderDate> }> {
  if (!facts.features.includes("dateReminders")) {
    return [];
  }
  return DATE_REMINDER_KINDS.filter(
    (kind) => isPageShown(facts.enabledPages, KIND_PAGE[kind], facts) && hasSource(kind, facts),
  ).map((kind) => ({
    kind,
    dates:
      kind === "business"
        ? businessReminderDatesAhead(facts.businessDates ?? [], facts.today)
        : reminderDatesAhead(kind, facts.accounts, facts.today),
  }));
}

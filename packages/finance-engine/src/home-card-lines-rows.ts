import { usesUkRules } from "./countries.js";
import { selectHomeCardLines } from "./home-card-lines.js";
import type { HomeCardLineAccount, HomeCardLines, HomeCardLinesInput } from "./home-card-lines.js";
import { ratesContextOn } from "./home-strip.js";
import type { UserProfileData } from "./profile.js";
import { workplacePensionMonthly } from "./workplace-pension.js";

export interface HomeCardLinesRows extends Pick<
  HomeCardLinesInput,
  "details" | "currentMonth" | "debts" | "asOf"
> {
  accounts: ReadonlyArray<HomeCardLineAccount>;
  closedAccounts: ReadonlyArray<HomeCardLineAccount>;
  profile: Partial<UserProfileData> | null | undefined;
  latestCheckInMonth: string | null | undefined;
}

/** The Home cards' lines from the saved rows, for web's Home and the phone's. */
export function selectHomeCardLinesFromRows(rows: HomeCardLinesRows): HomeCardLines {
  return selectHomeCardLines({
    accounts: [...rows.accounts, ...rows.closedAccounts],
    details: rows.details,
    currentMonth: rows.currentMonth,
    checkedIn: rows.latestCheckInMonth === rows.currentMonth,
    debts: rows.debts,
    asOf: rows.asOf,
    workplacePensionMonthly:
      usesUkRules(rows.profile?.country) && ratesContextOn(rows.asOf)
        ? workplacePensionMonthly(rows.profile, rows.asOf)
        : 0,
  });
}

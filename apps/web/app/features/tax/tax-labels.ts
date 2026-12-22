import {
  addableEstimateFact,
  categoryShortLabel,
  ESTIMATE_MISSING_PROMPT,
  FREQUENCY_OPTIONS,
  recordTypeCounts,
  RENTAL_SHARE_NOTICE,
  SCOTTISH_BANDS_NOTE,
  SOURCE_LABEL,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
} from "@flump/copy/selfAssessment";
import { getCategoriesForSource } from "@flump/finance-engine";
import type { TaxRecord, TaxSource } from "@flump/finance-engine";
import { Briefcase, Home, Laptop, PiggyBank } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";

export {
  addableEstimateFact,
  categoryShortLabel,
  ESTIMATE_MISSING_PROMPT,
  FREQUENCY_OPTIONS,
  recordTypeCounts,
  RENTAL_SHARE_NOTICE,
  SCOTTISH_BANDS_NOTE,
  SOURCE_LABEL,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
};

/** Where accounts, and so each rental property's share, are kept. */
export const ACCOUNTS_PATH = "/app/accounts";

/** Where the salary is saved. */
export const SALARY_SETTINGS_PATH = "/app/profile#settings-age-and-pay";

/** Each income source's seal glyph: the "Income sources" rows and the records groups. */
export const SOURCE_ICON: Record<TaxSource, IconComponent> = {
  "self-employed": Laptop,
  rental: Home,
  savings: PiggyBank,
  paye: Briefcase,
};

export const FREQUENCY_LABEL: Record<TaxRecord["frequency"], string> = {
  "one-off": "One-off",
  monthly: "Monthly",
  annual: "Yearly",
};

/** Amounts arrive as strings from TypeORM decimals; always hand the UI a number. */
export const recordAmount = (record: Pick<TaxRecord, "amount">): number =>
  typeof record.amount === "string" ? Number.parseFloat(record.amount) : record.amount;

/** The PAYE salary category. New records cannot choose it: see `selectableCategories`. */
export const PAYE_SALARY_CATEGORY = "paye_salary";

/**
 * The categories a record can choose. The saved profile salary is the one salary figure, so a new
 * PAYE record cannot be salary; it is a bonus, benefit or pension contribution on top. A record
 * already saved as salary keeps its category (`currentCategory`), so it can still be changed or
 * deleted and no saved data is dropped.
 */
export const selectableCategories = (
  source: TaxSource,
  type: "income" | "expense",
  currentCategory?: string,
) =>
  getCategoriesForSource(source, type).filter(
    (c) => c.id !== PAYE_SALARY_CATEGORY || c.id === currentCategory,
  );

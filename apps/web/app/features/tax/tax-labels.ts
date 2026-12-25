import {
  addableEstimateFact,
  categoryShortLabel,
  ESTIMATE_MISSING_PROMPT,
  FREQUENCY_OPTIONS,
  RECORD_GROUP_LABEL,
  recordTypeCounts,
  SCOTTISH_BANDS_NOTE,
  SOURCE_LABEL,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
} from "@flump/copy/selfAssessment";
import { getCategoriesForSource, PERSONAL_PENSION_CATEGORY } from "@flump/finance-engine";
import type { TaxRecord, TaxRecordGroup, TaxSource } from "@flump/finance-engine";
import { Briefcase, Home, Landmark, Laptop, PiggyBank } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";

export {
  addableEstimateFact,
  categoryShortLabel,
  ESTIMATE_MISSING_PROMPT,
  FREQUENCY_OPTIONS,
  RECORD_GROUP_LABEL,
  recordTypeCounts,
  SCOTTISH_BANDS_NOTE,
  SOURCE_LABEL,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
};

/** Where accounts, and so each rental property's share, are kept. */
export const ACCOUNTS_PATH = "/app/accounts";

/** Each seal glyph: the "Income sources" rows and the records groups. */
export const SOURCE_ICON: Record<TaxRecordGroup, IconComponent> = {
  "self-employed": Laptop,
  rental: Home,
  savings: PiggyBank,
  paye: Briefcase,
  pension: Landmark,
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
const PAYE_SALARY_CATEGORY = "paye_salary";

/**
 * The categories a record can choose. The saved profile salary is the one salary figure, so a new
 * PAYE record cannot be salary; it is a bonus, benefit or pension contribution on top. A record
 * already saved as salary keeps its category (`currentCategory`), so it can still be changed or
 * deleted and no saved data is dropped. A payment into the person's own pension has its own form.
 */
export const selectableCategories = (
  source: TaxSource,
  type: "income" | "expense",
  currentCategory?: string,
) =>
  getCategoriesForSource(source, type).filter(
    (c) =>
      (c.id !== PAYE_SALARY_CATEGORY && c.id !== PERSONAL_PENSION_CATEGORY) ||
      c.id === currentCategory,
  );

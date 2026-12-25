import { getCategoriesForSource, PERSONAL_PENSION_CATEGORY } from "@flump/finance-engine";
import type { TaxSource } from "@flump/finance-engine";

/** The PAYE salary category. New records cannot choose it: see `selectableCategories`. */
const PAYE_SALARY_CATEGORY = "paye_salary";

/**
 * The categories a record can choose. The saved profile salary is the one salary figure, so a new
 * PAYE record cannot be salary; it is a bonus, benefit or pension contribution on top. A record
 * already saved as salary keeps its category (`currentCategory`), so it can still be changed or
 * deleted and no saved data is dropped. A payment into the person's own pension has its own form.
 *
 * It has its own file because the category lists bring the whole tax calculator with them, and
 * `tax-labels` is read by pages that only need a label.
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

/**
 * Buy to let yields for the Mortgage page (web's `features/mortgage/btlYield.ts`, moved to the
 * engine for the mobile app in E12 S22 PR D). Rent is entered once, in Self Assessment, linked to a
 * property, and the Mortgage page reads it from there (slice 7, L22). Exported from
 * `@flump/finance-engine/self-assessment`, not the package root.
 */
import { BUY_TO_LET_PROPERTY_LABEL } from "./buy-to-let.js";
import { grossRentalYieldPct } from "./calculated-tax-figures.js";
import { getRecordAnnualTotalForTaxYear, isRecordActiveInTaxYear } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";

/**
 * The rent recorded in Self Assessment for one property in a tax year: the `rental_income`
 * records linked to its account (slice 7, L22). Rent is entered once, in Self Assessment, and the
 * Mortgage page reads it from there; unlinked rent cannot be put against a property.
 */
export function rentForPropertyInYear(
  records: ReadonlyArray<TaxRecordFields & { accountId?: string | null }>,
  propertyId: string,
  taxYear: string,
): number {
  return records
    .filter(
      (r) =>
        r.accountId === propertyId &&
        r.source === "rental" &&
        r.type === "income" &&
        r.category === "rental_income" &&
        isRecordActiveInTaxYear(r, taxYear),
    )
    .reduce((sum, r) => sum + getRecordAnnualTotalForTaxYear(r, taxYear), 0);
}

export interface BtlPropertyYield {
  id: string;
  name: string;
  /** Gross yield in per cent, or null with no linked rent or no value. */
  yieldPct: number | null;
}

/** Each rental property's gross yield for the tax year, from its linked rent and its value. */
export function btlPropertyYields(
  properties: ReadonlyArray<{ id: string; name: string; balance?: number | string | null }>,
  records: ReadonlyArray<TaxRecordFields & { accountId?: string | null }>,
  taxYear: string,
): Array<BtlPropertyYield> {
  return properties.map((p) => ({
    id: p.id,
    name: p.name,
    yieldPct: grossRentalYieldPct({
      rentForYear: rentForPropertyInYear(records, p.id, taxYear),
      propertyValue: Number(p.balance ?? 0) || 0,
    }),
  }));
}

/**
 * The buy to let overview's list, from the page's rental Property rows (`rentalProperties` of
 * `selectMortgagePage`): each by its saved name, or "Buy-to-let property" when it has none, with
 * its gross yield for the tax year. Web's Mortgage page and the mobile Mortgage screen both call it.
 */
export function selectBtlPropertyYields(
  rentalProperties: ReadonlyArray<{
    id?: string | number | null;
    name?: string | null;
    balance?: number | string | null;
  }>,
  records: ReadonlyArray<TaxRecordFields & { accountId?: string | null }>,
  taxYear: string,
): Array<BtlPropertyYield> {
  return btlPropertyYields(
    rentalProperties.map((row) => ({
      id: String(row.id),
      name: row.name?.trim() ? row.name : BUY_TO_LET_PROPERTY_LABEL,
      balance: row.balance,
    })),
    records,
    taxYear,
  );
}

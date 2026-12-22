import { MTD_NOTICE_DETAILS_LABEL, mtdNoticeCopy } from "@flump/copy/selfAssessment";
import type { MtdNoticeCopy, MtdNoticeLink } from "@flump/copy/selfAssessment";
import { mtdIncomeTaxPosition, rentalSharesFromAccounts } from "@flump/finance-engine";
import type {
  MtdIncomeTaxPosition,
  RentalShareAccount,
  TaxRecordFields,
} from "@flump/finance-engine";

/*
 * The Making Tax Digital for Income Tax notice (E28 slice A3). The figures and dates come from the
 * engine (`mtd-income-tax.ts`), the approved words from `@flump/copy/selfAssessment`.
 */
export { MTD_NOTICE_DETAILS_LABEL, mtdNoticeCopy };
export type { MtdNoticeCopy, MtdNoticeLink };

export interface MtdNoticeInputs {
  records: ReadonlyArray<TaxRecordFields>;
  employmentType?: "employed" | "self-employed" | "other" | null;
  accounts: ReadonlyArray<RentalShareAccount>;
  /** Today on the Europe/London clock (YYYY-MM-DD), from the loader so server and browser agree. */
  today: string;
}

/** The engine's position for the loaders, with rental shares read from Accounts. */
export function mtdNoticePosition(inputs: MtdNoticeInputs): MtdIncomeTaxPosition {
  return mtdIncomeTaxPosition({
    records: inputs.records,
    employmentType: inputs.employmentType ?? null,
    asOf: inputs.today,
    rentalShares: rentalSharesFromAccounts(inputs.accounts),
  });
}

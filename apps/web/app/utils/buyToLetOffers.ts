import { sectionSwitchAllowedInCountry } from "@flump/api-contract";
import { isPageEnabled } from "~/utils/pageConfig";

/** The kinds that make a row buy to let: a buy to let mortgage, and a property let out. */
const BUY_TO_LET_KINDS: ReadonlySet<string> = new Set(["btl_mortgage", "rental"]);

/**
 * Whether the forms offer to add buy to let: the landlord section switch is on (owner, 16 Dec
 * 2026) and the person's country has it. Rows already saved as buy to let stay as they are
 * whatever it says.
 */
export function offersBuyToLet(
  enabledPages: ReadonlyArray<string> | null | undefined,
  country?: string | null,
): boolean {
  return (
    sectionSwitchAllowedInCountry("landlord", country) && isPageEnabled(enabledPages, "landlord")
  );
}

/**
 * A form's kind options without the buy to let ones while the landlord switch is off. The kind
 * the row holds now is always kept, so a saved buy to let row still shows and saves its kind.
 */
export function kindOptionsFor<T extends { readonly value: string }>(
  options: ReadonlyArray<T>,
  landlordOn: boolean,
  current: string,
): Array<T> {
  return options.filter(
    (option) => landlordOn || !BUY_TO_LET_KINDS.has(option.value) || option.value === current,
  );
}

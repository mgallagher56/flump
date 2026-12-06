/**
 * How housing is paid, for the budget wizard's housing item (E12 S15), read from the page the
 * engine built: its linked housing line, named for the kind (`HOUSING_ROW_NAME`), is there when the
 * housing cost is known. The wizard reads only the kind, to name and link the item as web's does.
 *
 * Known gap (plan 9.10i): with the housing cost known and housing rows saved, none linked, the
 * page has no linked line, so the item is added unlinked; the engine exposing the page's
 * `housingPayment` would close it.
 */
import { HOUSING_ROW_NAME } from "@flump/finance-engine/budget";
import type { HousingPayment } from "@flump/finance-engine/budget";

const LINKED_HOUSING_ID = "linked:housing";

/** Every kind, checked complete against the engine's union. */
const KINDS: Record<HousingPayment["kind"], HousingPayment["kind"]> = {
  rent: "rent",
  mortgage: "mortgage",
  household: "household",
};

export function wizardHousingPayment(
  rows: ReadonlyArray<{ id: string; name: string; amount: number; notSet?: boolean }>,
): HousingPayment | null {
  const line = rows.find((row) => row.id === LINKED_HOUSING_ID && row.notSet !== true);
  if (!line) {
    return null;
  }
  const kind = Object.values(KINDS).find((k) => HOUSING_ROW_NAME[k] === line.name);
  return kind ? { kind, monthly: line.amount, paymentEstimated: false } : null;
}

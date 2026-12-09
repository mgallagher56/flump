/**
 * Display names of the banks Flump knows, by lowercase institution id. The name is a fixed lookup
 * from `institution_id`, so it is not stored (E36 decision D2, owner, 9 Dec 2026: the column
 * `bank_connections.institution_name` was dropped by DropBankConnectionInstitutionName1795790000000,
 * which keeps its own frozen copy of this list).
 */
const INSTITUTION_NAMES = new Map(
  Object.entries({
    starling: "Starling Bank",
    monzo: "Monzo Bank",
    trading212: "Trading 212",
    hsbc: "HSBC Bank",
    barclays: "Barclays",
    revolut: "Revolut",
    santander: "Santander",
    natwest: "NatWest",
    lloyds: "Lloyds Bank",
    chase: "Chase",
  }),
);

/** The name shown for a bank connection: the known name of its institution, else the id itself. */
export function institutionDisplayName(institutionId: string): string {
  // A Map, so an id such as "constructor" never reads an inherited object property.
  return INSTITUTION_NAMES.get(institutionId.toLowerCase()) ?? institutionId;
}

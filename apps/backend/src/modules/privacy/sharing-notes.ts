import type { ViewAccessKind, ViewAccessPartKey } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import type { EntityManager } from "typeorm";
import { ViewAccess } from "../../entities/view-access.entity";
import { businessNotes } from "./business-notes";
import { splitCostsNotes } from "./split-costs-notes";

/** What the export says of the things a person shares outside a household: group costs, a business and looks. */
export async function sharingNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  return [
    ...(await splitCostsNotes(manager, userId)),
    ...(await businessNotes(manager, userId)),
    ...(await viewAccessNotes(manager, userId)),
  ];
}

const PART_NAMES: Record<ViewAccessPartKey, string> = {
  pay: "pay and pension",
  accounts: "accounts and debts",
  budget: "budget",
};
const VIEWER_NAMES: Record<ViewAccessKind, string> = {
  accountant: "accountant",
  adviser: "adviser",
  other: "someone else",
};

/**
 * View-only access (USER_LINKED_TABLES). For access the person gave, everything they chose and when
 * it was used. For access they were given, who they are to the other person and the dates: never who
 * that person is, what they shared or any figure of theirs, which are that person's own data.
 */
async function viewAccessNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const rows = await manager.getRepository(ViewAccess).find({
    where: [{ giverUserId: userId }, { viewerUserId: userId }],
    order: { createdAt: "ASC", id: "ASC" },
  });
  return rows.map((row) => {
    const looked =
      row.firstLookedOn && row.lastLookedOn
        ? ` First looked on ${row.firstLookedOn} and last on ${row.lastLookedOn}.`
        : "";
    if (row.giverUserId !== userId) {
      // The same words whether it is open, ran out, or was stopped: a viewer is never told that the
      // other person stopped it.
      return `View-only access: on ${getUkCalendarDate(row.createdAt)} you were given access to look at somebody's finances, as their ${row.kind === "other" ? "chosen viewer" : VIEWER_NAMES[row.kind]}, until ${row.endsOn} at the latest.${looked}`;
    }
    const ends = row.endedOn ? `It ended on ${row.endedOn}.` : `The last day is ${row.endsOn}.`;
    const shown = [
      ...row.parts.map((part) => PART_NAMES[part]),
      ...row.taxYears.map((year) => `Self Assessment records for ${year}`),
    ].join(", ");
    const link = row.linkExpiresAt
      ? ` The link has not been opened and stops working on ${getUkCalendarDate(row.linkExpiresAt)}.`
      : "";
    return `View-only access: on ${getUkCalendarDate(row.createdAt)} you gave access to ${row.email ?? "an address since removed"} (${VIEWER_NAMES[row.kind]}), to see: ${shown}. ${ends}${link}${looked}`;
  });
}

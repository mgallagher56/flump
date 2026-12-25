import type { ViewAccessDto, ViewAccessMonths } from "@flump/api-contract";
import { addUkCalendarMonths, getUkCalendarDate } from "@flump/format";
import {
  ForbiddenException,
  GoneException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { ViewAccess } from "../../entities/view-access.entity";

/**
 * View-only access: when it works and what it is called, worked out from a row and the time alone,
 * so the giver's page, the viewer's page and the reads agree. Every date is a UK calendar date: the
 * giver is told "until 25 March", so it works all of that day in the UK and stops at midnight.
 */

/** The last day access given or extended at `now` works: the same day N months on, or month end. */
export const viewAccessEnd = (now: Date, months: ViewAccessMonths): string =>
  getUkCalendarDate(addUkCalendarMonths(now, months));

/** The link has not been opened and still works. */
export const isWaiting = (row: Pick<ViewAccess, "linkExpiresAt">, now: Date): boolean =>
  row.linkExpiresAt !== null && row.linkExpiresAt.getTime() > now.getTime();

/** Somebody has opened it, and nobody has ended it. */
const isOpened = (row: Pick<ViewAccess, "viewerUserId" | "endedOn">): boolean =>
  row.viewerUserId !== null && row.endedOn === null;

/** The viewer can look now. */
export const isOpen = (
  row: Pick<ViewAccess, "viewerUserId" | "endedOn" | "endsOn">,
  now: Date,
): boolean => isOpened(row) && row.endsOn >= getUkCalendarDate(now);

/** Waiting or open: what counts towards the most a person can have, and what can be changed. */
export const isInForce = (row: ViewAccess, now: Date): boolean =>
  isWaiting(row, now) || isOpen(row, now);

/** The values of `next` that `current` does not hold. */
export const added = <T>(current: ReadonlyArray<T>, next: ReadonlyArray<T>): Array<T> =>
  next.filter((value) => !current.includes(value));

export const sameValues = <T>(a: ReadonlyArray<T>, b: ReadonlyArray<T>): boolean =>
  added(a, b).length === 0 && added(b, a).length === 0;

/** The giver's own view of a row. A link nobody opened in time is not shown, so not given here. */
export function viewAccessDto(row: ViewAccess, now: Date): ViewAccessDto {
  const waiting = row.linkExpiresAt !== null;
  const status = waiting ? "waiting" : isOpen(row, now) ? "open" : "ended";
  return {
    id: row.id,
    email: row.email,
    kind: row.kind,
    parts: row.parts,
    taxYears: row.taxYears,
    status,
    givenAt: row.createdAt.toISOString(),
    endsOn: row.endsOn,
    linkExpiresAt: row.linkExpiresAt?.toISOString() ?? null,
    firstLookedOn: row.firstLookedOn,
    lastLookedOn: row.lastLookedOn,
    // Access that ran out has no `ended_on` of its own: it ended on its last day.
    endedOn: status === "ended" ? (row.endedOn ?? row.endsOn) : null,
  };
}

/** Never existed, somebody else's, stopped, left or run out: one answer, so it says nothing. */
export const viewAccessNotFound = () => new NotFoundException("Access not found");

/** One 410 for every link that cannot be used, saying nothing of why. */
export const linkUnusable = () =>
  new GoneException({
    statusCode: 410,
    error: "invite_unusable",
    message: "This link cannot be used.",
  });

/** The link is good but is for another address. Never says which one. */
export const wrongEmail = () =>
  new ForbiddenException({
    statusCode: 403,
    error: "wrong_email",
    message: "This link is for a different email address.",
  });

/** WorkOS could not say which address the caller has confirmed, so nothing was opened. */
export const emailCheckUnavailable = () =>
  new ServiceUnavailableException({
    code: "service_unavailable",
    message: "Your email address could not be checked just now. Try again in a few minutes.",
  });

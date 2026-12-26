import { createHash } from "node:crypto";
import {
  GiveViewAccessRequest,
  GiveViewAccessResponse,
  OpenViewAccessResponse,
  PreviewViewAccessRequest,
  UpdateViewAccessRequest,
  ViewAccessDoneResponse,
  ViewAccessDto,
  VIEW_ACCESS_MONTHS,
  ViewAccessFiguresDto,
  ViewAccessListResponse,
  ViewedAccessListResponse,
  ViewedAccessResponse,
} from "@flump/api-contract";
import { VIEW_ACCESS_FORM, VIEW_ACCESS_SETTINGS, VIEWED } from "@flump/copy/viewAccess";
import { addUkCalendarMonths, getUkCalendarDate } from "@flump/format";
import { data } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { isBackendStatus } from "~/features/household/household.server";
import { expectedOrigin } from "~/security/csrf.server";
import { backendFetch } from "~/services/backend-client.server";
import {
  BackendError,
  isAreaClosed,
  isRecentLoginRequired,
  isTermsNotAccepted,
} from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { VIEW_JOIN_PATH } from "./viewAccess";
import type { ViewAccessActionData, ViewAccessEnd, ViewAccessState } from "./viewAccess";

const answer = (body: ViewAccessActionData, status = 200) =>
  data<ViewAccessActionData>(body, { status, headers: { "Cache-Control": "no-store" } });

const refused = (error: string, status = 400) =>
  answer({ ok: false, problem: "other", error }, status);

/** An intent the page does not have: nothing was done. */
export const unknownIntent = () => refused(VIEW_ACCESS_FORM.saveFailed);

// ---------------------------------------------------------------------------
// The giver
// ---------------------------------------------------------------------------

/** GET /view-access: who can look, who could, and the tax years that have records. */
export const readViewAccess = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<ViewAccessListResponse> =>
  backendFetch("/view-access", { accessToken, signal, schema: ViewAccessListResponse });

/** The same for Settings: null when the read failed. An older backend with no such route has none. */
export const readViewAccessState = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<ViewAccessState> =>
  readViewAccess(accessToken, signal).catch((error: unknown): ViewAccessState =>
    isBackendStatus(error, 404) ? { items: [], taxYears: [] } : null,
  );

/** What each choice of end would be today, counted as the server counts it. */
export const viewAccessEnds = (now = new Date()): Array<ViewAccessEnd> =>
  VIEW_ACCESS_MONTHS.map((months) => ({
    months,
    endsOn: getUkCalendarDate(addUkCalendarMonths(now, months)),
  }));

/** The signed-in person's token for a page that needs one, or a sign-in. */
export async function viewAccessToken(args: LoaderFunctionArgs | ActionFunctionArgs) {
  return (await viewAccessGiver(args)).accessToken;
}

/** The token, with the mark that ties ticks kept in the browser to this person. Never their id. */
export async function viewAccessGiver(args: LoaderFunctionArgs | ActionFunctionArgs) {
  const session = await getAuthSession(args, { ensureSignedIn: true });
  const { accessToken } = session;
  const user: unknown = session.user;
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/view-access"));
  }
  const known =
    typeof user === "object" && user !== null && "id" in user && typeof user.id === "string";
  const personMark = known
    ? createHash("sha256").update(`view-access-draft:${user.id}`).digest("base64url")
    : null;
  return { accessToken, personMark };
}

/**
 * A failed write in words. Never the backend's own text, and never the address typed. Throws for
 * terms not yet accepted, which have a page of their own.
 */
function writeFailed(error: unknown, failed: string) {
  if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
    throwRouteError(error);
  }
  const status = error.status ?? 502;
  if (isRecentLoginRequired(error)) {
    return answer({ ok: false, problem: "recent-login", error: failed }, status);
  }
  if (isBackendStatus(error, 409, "nothing_left")) {
    return answer(
      { ok: false, problem: "nothing-left", error: VIEW_ACCESS_FORM.nothingLeft },
      status,
    );
  }
  if (isBackendStatus(error, 409, "too_many_open")) {
    return refused(VIEW_ACCESS_FORM.tooMany, status);
  }
  if (isBackendStatus(error, 400, "tax_year_without_records")) {
    return refused(VIEW_ACCESS_FORM.noRecords, status);
  }
  return refused(status === 429 ? VIEW_ACCESS_FORM.busy : failed, status);
}

const ticksOf = (form: FormData) => ({
  parts: form.getAll("parts"),
  taxYears: form.getAll("taxYears"),
});

const monthsOf = (form: FormData): number | undefined => {
  const months = form.get("months");
  return typeof months === "string" && months !== "" ? Number(months) : undefined;
};

/** The figures as somebody with these ticks would see them, worked out as the viewer's page is. */
export async function previewAction(accessToken: string, form: FormData) {
  const body = PreviewViewAccessRequest.safeParse(ticksOf(form));
  if (!body.success) {
    return refused(VIEW_ACCESS_FORM.previewFailed);
  }
  try {
    const figures = await backendFetch("/view-access/preview", {
      accessToken,
      method: "POST",
      body: body.data,
      idempotencyKey: false,
      schema: ViewAccessFiguresDto,
    });
    return answer({ ok: true, done: "preview", figures, figuresOn: getUkCalendarDate(new Date()) });
  } catch (error) {
    return writeFailed(error, VIEW_ACCESS_FORM.previewFailed);
  }
}

/** Gives access. The link is in this answer and nowhere else: reloading the page loses it. */
export async function giveAction(request: Request, accessToken: string, form: FormData) {
  const body = GiveViewAccessRequest.safeParse({
    ...ticksOf(form),
    email: form.get("email"),
    kind: form.get("kind"),
    months: monthsOf(form),
  });
  if (!body.success) {
    return body.error.issues.some(({ path }) => path[0] === "email")
      ? refused(VIEW_ACCESS_FORM.emailInvalid)
      : refused(VIEW_ACCESS_FORM.makeFailed);
  }
  try {
    const { access, token } = await backendFetch("/view-access", {
      accessToken,
      method: "POST",
      body: body.data,
      idempotencyKey: false,
      schema: GiveViewAccessResponse,
    });
    // Built from the address the person is using, so the link opens the same app.
    const link = `${expectedOrigin(request)}${VIEW_JOIN_PATH}/${token}`;
    return answer({ ok: true, done: "given", access, link });
  } catch (error) {
    return writeFailed(error, VIEW_ACCESS_FORM.makeFailed);
  }
}

/** Sends only what to add, what to remove and a new end, so another tab's change is kept. */
export async function saveAction(accessToken: string, id: string, form: FormData) {
  const side = (name: "add" | "remove") => ({
    parts: form.getAll(`${name}Parts`),
    taxYears: form.getAll(`${name}TaxYears`),
  });
  const body = UpdateViewAccessRequest.safeParse({
    add: side("add"),
    remove: side("remove"),
    months: monthsOf(form),
  });
  if (!body.success) {
    return refused(VIEW_ACCESS_FORM.saveFailed);
  }
  try {
    await backendFetch(`/view-access/${encodeURIComponent(id)}`, {
      accessToken,
      method: "PATCH",
      body: body.data,
      schema: ViewAccessDto,
    });
    return answer({ ok: true, done: "saved" });
  } catch (error) {
    if (isBackendStatus(error, 404) && !isAreaClosed(error)) {
      return refused(VIEW_ACCESS_FORM.ended, 404);
    }
    return writeFailed(error, VIEW_ACCESS_FORM.saveFailed);
  }
}

/** Ends an access at once. Works while the area is off, and never needs a recent sign-in. */
export async function stopAction(accessToken: string, id: FormDataEntryValue | null) {
  if (typeof id !== "string" || id === "") {
    return refused(VIEW_ACCESS_SETTINGS.stopFailed);
  }
  try {
    await backendFetch(`/view-access/${encodeURIComponent(id)}/stop`, {
      accessToken,
      method: "POST",
      body: {},
      idempotencyKey: false,
      schema: ViewAccessDoneResponse,
    });
    return answer({ ok: true, done: "stopped", id });
  } catch (error) {
    return writeFailed(error, VIEW_ACCESS_SETTINGS.stopFailed);
  }
}

// ---------------------------------------------------------------------------
// The viewer
// ---------------------------------------------------------------------------

/** GET /viewed-access: everyone who lets the caller look. */
export const readViewedList = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<ViewedAccessListResponse> =>
  backendFetch("/viewed-access", { accessToken, signal, schema: ViewedAccessListResponse });

/**
 * One person's figures, or null when the caller cannot look: ended, stopped, never theirs and
 * unknown all answer the same 404, and the page says the same for each.
 */
export async function readViewed(
  accessToken: string,
  id: string,
  signal?: AbortSignal,
): Promise<ViewedAccessResponse | null> {
  try {
    return await backendFetch(`/viewed-access/${encodeURIComponent(id)}`, {
      accessToken,
      signal,
      schema: ViewedAccessResponse,
    });
  } catch (error) {
    // 400: an address that is not the id of an access.
    if (isBackendStatus(error, 404) || isBackendStatus(error, 400)) {
      return null;
    }
    throwRouteError(error);
  }
}

/** Opens a link for the signed-in person. Answers the id of what they can now look at. */
export const openViewAccess = (
  accessToken: string,
  token: string,
): Promise<OpenViewAccessResponse> =>
  backendFetch("/viewed-access/open", {
    accessToken,
    method: "POST",
    body: { token },
    idempotencyKey: false,
    schema: OpenViewAccessResponse,
  });

/** The viewer stops looking, for good. */
export async function leaveAction(accessToken: string, id: FormDataEntryValue | null | undefined) {
  if (typeof id !== "string" || id === "") {
    return refused(VIEWED.leaveFailed);
  }
  try {
    await backendFetch(`/viewed-access/${encodeURIComponent(id)}/leave`, {
      accessToken,
      method: "POST",
      body: {},
      idempotencyKey: false,
      schema: ViewAccessDoneResponse,
    });
    return answer({ ok: true, done: "left" });
  } catch (error) {
    // Already ended: what they asked for is so.
    if (isBackendStatus(error, 404)) {
      return answer({ ok: true, done: "left" });
    }
    return writeFailed(error, VIEWED.leaveFailed);
  }
}

import {
  AddFeatureReviewRequest,
  AdminFeatureDto,
  AdminFeatureListResponse,
  DeleteFeatureReviewResponse,
  FeatureReviewDto,
  isFeatureKey,
  SetFeatureStateRequest,
} from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import { PageBody, PageHeader } from "@repo/ui";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, useLoaderData } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { FeatureFlagList } from "~/features/rollout-admin/components/FeatureFlagList/FeatureFlagList";
import { ROLLOUT_ACTION } from "~/features/rollout-admin/rolloutAdmin";
import type { BulkStateResult, StateChange } from "~/features/rollout-admin/rolloutAdmin";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isRecentLoginRequired } from "~/services/backend-error";
import {
  ifMatchFromForm,
  isConflict,
  revalidateOnConflict,
  versionEtag,
} from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Rollout | Flump" }];

/** A 412 on a state change means the page shows old states: reload them. */
export const shouldRevalidate = revalidateOnConflict;

/**
 * The owner's rollout page (admins in `BETA_ADMIN_USER_IDS` only): each area's state and its
 * review records. Everyone else gets the backend's 404, shown as "We cannot find that page", so
 * the page gives nothing away. It belongs to no rollout flag, so it is never closed by one.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/features/admin"));
  }
  try {
    const list = await backendFetch("/features/admin", {
      accessToken,
      signal: args.request.signal,
      schema: AdminFeatureListResponse,
    });
    // Today's UK date, read once on the server: the latest date a step can be recorded on.
    return data({ features: list.features, today: getUkCalendarDate(new Date()) });
  } catch (error) {
    throwRouteError(error);
  }
};

export type RolloutActionData =
  | { intent: "setState" | "addReview" | "deleteReview"; success: true }
  | BulkStateResult
  | { success: false; error: string; conflict?: true };

const UNKNOWN_CHANGE_ERROR =
  "That did not work. Nothing has changed. Reload the page and try again.";
export const REVIEW_INPUT_ERROR =
  "Choose a step, enter who checked it and the date. A link must start with https://.";
export const FUTURE_DATE_ERROR = "The date cannot be after today.";

const fail = (error: string) => data<RolloutActionData>({ success: false, error }, { status: 400 });

const refused = (error: unknown) =>
  isRecentLoginRequired(error)
    ? data({ success: false as const, error: RECENT_LOGIN_MESSAGE }, { status: 403 })
    : actionErrorResponse(error);

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/**
 * The areas in a change to several, as the page posts them: a JSON list in the `changes` field.
 * Null when it is not a list of known areas, each named once.
 */
function readChanges(form: FormData): Array<StateChange> | null {
  let posted: unknown;
  try {
    posted = JSON.parse(text(form, "changes"));
  } catch {
    return null;
  }
  if (!Array.isArray(posted) || posted.length === 0) {
    return null;
  }
  const changes = new Map<FeatureKey, StateChange>();
  for (const item of posted as Array<unknown>) {
    const { key, version } = (item ?? {}) as { key?: unknown; version?: unknown };
    if (!isFeatureKey(key) || changes.has(key)) {
      return null;
    }
    changes.set(key, { key, version: typeof version === "string" ? version : null });
  }
  return [...changes.values()];
}

/**
 * Sets several areas to one state, one save at a time, each with the version the page read. An area
 * changed elsewhere is skipped and the rest are still saved. Any other failure (the backend is
 * down, too many requests) would stop the rest too, so it ends there. The answer is a 200 that
 * names what was and was not saved, so the page always reloads the saved states.
 */
async function setStates(form: FormData, accessToken: string) {
  const parsed = SetFeatureStateRequest.safeParse({ state: form.get("state") });
  const changes = readChanges(form);
  if (!parsed.success || !changes) {
    return fail(UNKNOWN_CHANGE_ERROR);
  }
  const changed: Array<FeatureKey> = [];
  let failure: string | undefined;
  let conflict = false;
  for (const { key, version } of changes) {
    try {
      await backendFetch(`/features/admin/${encodeURIComponent(key)}/state`, {
        accessToken,
        method: "PUT",
        body: parsed.data,
        ifMatch: versionEtag(version),
        schema: AdminFeatureDto,
      });
      changed.push(key);
    } catch (error) {
      failure = refused(error).data.error;
      conflict = isConflict(error);
      if (!conflict) {
        break;
      }
    }
  }
  const saved = new Set(changed);
  return data<RolloutActionData>({
    intent: "setStates",
    success: failure === undefined,
    state: parsed.data.state,
    changed,
    notChanged: changes.map(({ key }) => key).filter((key) => !saved.has(key)),
    error: failure,
    conflict,
  });
}

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/features/admin"));
  }
  const form = await args.request.formData();
  const intent = form.get("intent");
  if (intent === "setStates") {
    return setStates(form, accessToken);
  }
  const rawKey = text(form, "key");
  if (!isFeatureKey(rawKey)) {
    return fail(UNKNOWN_CHANGE_ERROR);
  }
  const key = encodeURIComponent(rawKey);
  try {
    if (intent === "setState") {
      const parsed = SetFeatureStateRequest.safeParse({ state: form.get("state") });
      if (!parsed.success) {
        return fail(UNKNOWN_CHANGE_ERROR);
      }
      // The version the page read, when a state is saved; an unsaved area sends none.
      await backendFetch(`/features/admin/${key}/state`, {
        accessToken,
        method: "PUT",
        body: parsed.data,
        ifMatch: ifMatchFromForm(form),
        schema: AdminFeatureDto,
      });
      return data<RolloutActionData>({ intent, success: true });
    }
    if (intent === "addReview") {
      const link = text(form, "link");
      const note = text(form, "note");
      const parsed = AddFeatureReviewRequest.safeParse({
        step: form.get("step"),
        checkedBy: text(form, "checkedBy"),
        checkedOn: text(form, "checkedOn"),
        // An empty link or note is left out.
        link: link || undefined,
        note: note || undefined,
      });
      if (!parsed.success) {
        return fail(REVIEW_INPUT_ERROR);
      }
      // ISO dates compare as strings; the backend checks this too.
      if (parsed.data.checkedOn > getUkCalendarDate(new Date())) {
        return fail(FUTURE_DATE_ERROR);
      }
      await backendFetch(`/features/admin/${key}/reviews`, {
        accessToken,
        method: "POST",
        body: parsed.data,
        schema: FeatureReviewDto,
      });
      return data<RolloutActionData>({ intent, success: true });
    }
    if (intent === "deleteReview") {
      const id = encodeURIComponent(text(form, "id"));
      if (!id) {
        return fail(UNKNOWN_CHANGE_ERROR);
      }
      await backendFetch(`/features/admin/${key}/reviews/${id}`, {
        accessToken,
        method: "DELETE",
        schema: DeleteFeatureReviewResponse,
      });
      return data<RolloutActionData>({ intent, success: true });
    }
  } catch (error) {
    return refused(error);
  }
  return fail(UNKNOWN_CHANGE_ERROR);
};

const RolloutRoute = (): ReactElement => {
  const { features, today } = useLoaderData<typeof loader>();
  return (
    <PageBody>
      {/* Opened from Settings > Security ("Manage rollout"). */}
      <BackLink to="/app/settings?tab=security">Back to settings</BackLink>
      <PageHeader
        description="Choose who can use each area of Flump: nobody, testers or everyone. Only you see this page."
        title="Rollout"
      />
      <FeatureFlagList
        features={features}
        signInAgain={{
          message: RECENT_LOGIN_MESSAGE,
          action: <SignInAgainButton returnPath={ROLLOUT_ACTION} />,
        }}
        today={today}
      />
    </PageBody>
  );
};

export default RolloutRoute;

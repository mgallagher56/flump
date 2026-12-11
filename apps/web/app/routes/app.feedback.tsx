import {
  BetaAdminDeleteResponse,
  FeedbackReportDto,
  FeedbackReportListResponse,
  UpdateFeedbackReportRequest,
} from "@flump/api-contract";
import { MessageSquare } from "@flump/icons/web";
import { PageBody, PageHeader, PageSection } from "@repo/ui";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, useLoaderData } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { FeedbackInbox } from "~/features/send-feedback/components/FeedbackInbox/FeedbackInbox";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Feedback | Flump" }];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The owner's feedback inbox (admins in `BETA_ADMIN_USER_IDS` only, beside the invites page).
 * Everyone else gets the backend's 404, shown as "We cannot find that page".
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/beta/admin/feedback"));
  }
  try {
    const list = await backendFetch("/beta/admin/feedback", {
      accessToken,
      signal: args.request.signal,
      schema: FeedbackReportListResponse,
    });
    return data({ reports: list.reports }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    throwRouteError(error);
  }
};

export type FeedbackInboxActionData =
  | { intent: "status" | "links" | "delete"; success: true }
  | { success: false; error: string };

/** The request did not name a note or a change this page makes: nothing was sent to the API. */
const UNKNOWN_CHANGE_ERROR =
  "We could not make that change. Nothing has changed. Reload the page and try again.";

const fail = (error: string) =>
  data<FeedbackInboxActionData>({ success: false, error }, { status: 400 });

/** An empty field removes the link (null); anything else is checked by the contract. */
const linkValue = (value: FormDataEntryValue | null): string | null => {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? null : text;
};

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/beta/admin/feedback"));
  }
  const form = await args.request.formData();
  const intent = form.get("intent");
  const rawId = String(form.get("id") ?? "");
  if (!UUID.test(rawId)) {
    return fail(UNKNOWN_CHANGE_ERROR);
  }
  const id = encodeURIComponent(rawId);
  try {
    if (intent === "status" || intent === "links") {
      const parsed = UpdateFeedbackReportRequest.safeParse(
        intent === "status"
          ? { status: form.get("status") }
          : {
              githubIssueUrl: linkValue(form.get("githubIssueUrl")),
              trelloCardUrl: linkValue(form.get("trelloCardUrl")),
            },
      );
      if (!parsed.success) {
        return fail(
          intent === "status"
            ? "We could not save the status. Nothing has changed. Try again."
            : "We could not save the links. Nothing has changed. Check them and try again.",
        );
      }
      await backendFetch(`/beta/admin/feedback/${id}`, {
        accessToken,
        method: "PATCH",
        body: parsed.data,
        ifMatch: ifMatchFromForm(form),
        schema: FeedbackReportDto,
      });
      return data<FeedbackInboxActionData>({ intent, success: true });
    }
    if (intent === "delete") {
      await backendFetch(`/beta/admin/feedback/${id}`, {
        accessToken,
        method: "DELETE",
        schema: BetaAdminDeleteResponse,
      });
      return data<FeedbackInboxActionData>({ intent, success: true });
    }
  } catch (error) {
    return actionErrorResponse(error);
  }
  return fail(UNKNOWN_CHANGE_ERROR);
};

const FeedbackRoute = (): ReactElement => {
  const { reports } = useLoaderData<typeof loader>();
  return (
    <PageBody>
      {/* Opened from Settings > Security ("Open feedback inbox"). */}
      <BackLink to="/app/settings?tab=security">Back to settings</BackLink>
      <PageHeader
        description="Notes people sent with Send feedback. Only you see this page."
        title="Feedback"
      />
      <PageSection
        description="Newest first. Write a public summary to make a GitHub issue. The issue never carries the note or who sent it."
        icon={MessageSquare}
        title="Inbox"
      >
        <FeedbackInbox reports={reports} />
      </PageSection>
    </PageBody>
  );
};

export default FeedbackRoute;

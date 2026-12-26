import {
  AiDataAccessResponse,
  ImportBatchListResponse,
  isAiSetUpOpen,
  leftOutAnswers,
  McpConnectionListResponse,
  openAiSetUpImport,
} from "@flump/api-contract";
import type {
  AiDataSet,
  ImportBatchListResponse as ListedImports,
  LeftOutAnswer,
} from "@flump/api-contract";
import { redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { loadImportReview } from "~/features/imports/loadImportReview.server";
import type { ImportReviewData } from "~/features/imports/loadImportReview.server";
import { hasSeenIntro, ONBOARDING_ROUTE, WELCOME_ROUTE } from "~/features/intro/introRoutes";
import type { UserProfile } from "~/hooks/useUserProfile";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { BackendError, isAccountErased, isTermsNotAccepted } from "~/services/backend-error";
import { readEntitlements } from "~/services/entitlements.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { loadRootProfile } from "~/services/root-profile.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export interface AiSetUpConnection {
  id: string;
  clientId: string;
  clientName: string | null;
  createdAt: string;
  status: "pending" | "approved" | "revoked";
}
export interface AiSetUpProgress {
  plus: boolean;
  dataSets: Array<AiDataSet>;
  sharesDetails: boolean;
  apps: Array<AiSetUpConnection>;
  imports: ListedImports;
  review: ImportReviewData | null;
}

export interface OpenAiSetUp {
  accessToken: string;
  profile: UserProfile;
}
export async function openAiSetUp(
  args: LoaderFunctionArgs,
  { allowsFinished }: { allowsFinished: boolean },
): Promise<OpenAiSetUp | Response> {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }
  const { signal } = args.request;
  try {
    const [profile, features] = await Promise.all([
      loadRootProfile(args.context, accessToken, signal),
      loadRootFeatures(accessToken, signal),
    ]);
    if (profile.onboardingCompleted) {
      return allowsFinished && isAiSetUpOpen(features) ? { accessToken, profile } : redirect("/");
    }
    if (!hasSeenIntro(profile, "tour")) {
      return redirect(WELCOME_ROUTE);
    }
    return isAiSetUpOpen(features) ? { accessToken, profile } : redirect(ONBOARDING_ROUTE);
  } catch (error) {
    throwRouteError(error);
  }
}

const stopsThePage = (error: unknown) =>
  error instanceof Response ||
  (error instanceof BackendError &&
    (isAccountErased(error) || isTermsNotAccepted(error) || error.kind === "unauthorised"));

async function readProgress(
  args: LoaderFunctionArgs,
  accessToken: string,
): Promise<AiSetUpProgress> {
  const { signal } = args.request;
  const [entitlements, access, connections, batches] = await Promise.all([
    readEntitlements(accessToken, signal),
    backendFetch("/ai-data-access", { accessToken, signal, schema: AiDataAccessResponse }),
    backendFetchAll("/mcp-connections", { accessToken, signal, schema: McpConnectionListResponse }),
    backendFetch("/imports", { accessToken, signal, schema: ImportBatchListResponse }),
  ]);
  const open = openAiSetUpImport(batches);
  const saved = batches.find((batch) => batch.status === "committed");
  const review =
    open && !open.stillArriving
      ? await loadImportReview({ ...args, params: { ...args.params, id: open.batchId } })
      : null;
  return {
    plus: entitlements.plus,
    dataSets: access.dataSets,
    sharesDetails: access.showPersonalDetails,
    apps: connections.map(({ id, clientId, clientName, createdAt, status }) => ({
      id,
      clientId,
      clientName,
      createdAt,
      status,
    })),
    imports: [open && { ...open, status: review?.batch.status ?? open.status }, saved].filter(
      (batch) => batch != null,
    ),
    review: review?.initialPreview ? review : null,
  };
}
export async function loadAiSetUpProgress(
  args: LoaderFunctionArgs,
  accessToken: string,
): Promise<AiSetUpProgress | null> {
  try {
    return await readProgress(args, accessToken);
  } catch (error) {
    if (stopsThePage(error)) {
      throwRouteError(error);
    }
    return null;
  }
}

export interface AiSetUpFacts {
  setUpDone: boolean;
  leftOut: Array<LeftOutAnswer>;
}

export const factsOf = (profile: UserProfile): AiSetUpFacts => ({
  setUpDone: Boolean(profile.onboardingCompleted),
  leftOut: leftOutAnswers(profile),
});

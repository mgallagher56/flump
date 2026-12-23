import { callBackend } from "@flump/api-client";
import {
  JoinSplitGroupRequest,
  JoinSplitGroupResponse,
  PublicFeatureListResponse,
  SharedSplitGroupResponse,
  SplitLinkToken,
} from "@flump/api-contract";
import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect } from "react-router";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { signedClientIpHeaders } from "~/services/client-ip.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { getMarketingUrl } from "~/utils/marketingUrl";
import {
  clearSplitLinkCookie,
  readSplitLinkCookie,
  splitLinkCookie,
} from "./split-link-cookie.server";
import { SPLIT_COSTS_ROUTE, SPLIT_LINK_ROUTE } from "./splitCosts";
import type { SharedGroupOffer } from "./splitCosts";

const NO_STORE = { "Cache-Control": "no-store" };
const TIMEOUT_MS = 5000;

const statusOf = (error: unknown): number =>
  error instanceof BackendError ? (error.status ?? 0) : 0;

/** The backend with no session. The browser's address goes along, so its limit counts this person. */
const asGuest = (request: Request) => ({
  baseUrl: apiConfig.apiBaseUrl,
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  headers: () => withRequestIdHeader(signedClientIpHeaders(request)),
});

/** `/split/<token>`: puts the secret in a cookie and leaves the address that holds it at once. */
export function openSplitLink({ request, params }: LoaderFunctionArgs): Response {
  const token = SplitLinkToken.safeParse(params.token);
  return redirect(SPLIT_LINK_ROUTE, {
    headers: {
      ...NO_STORE,
      "Set-Cookie": token.success
        ? splitLinkCookie(request, token.data)
        : clearSplitLinkCookie(request),
    },
  });
}

/** The group the cookie's link shows, or null when there is no link or it does not work. */
async function sharedGroup(request: Request): Promise<SharedSplitGroupResponse | null> {
  const token = readSplitLinkCookie(request);
  if (!token) {
    return null;
  }
  try {
    const answer = await callBackend(asGuest(request), "/split-links/open", {
      method: "POST",
      body: { token },
      idempotencyKey: false,
      schema: SharedSplitGroupResponse,
      timeoutMs: TIMEOUT_MS,
      signal: request.signal,
    });
    return answer.data;
  } catch (error) {
    if (statusOf(error) === 404) {
      return null;
    }
    return throwRouteError(error);
  }
}

/** The person `?me=` names, if they are in the group and their name can still be taken. */
const personIn = (group: SharedSplitGroupResponse, url: URL) =>
  group.people.find((p) => p.id === url.searchParams.get("me") && p.name !== null);

/** Whether Group expenses is open to everyone. When it is not known, it is not. */
async function openToEveryone(request: Request): Promise<boolean> {
  try {
    const { data: open } = await callBackend(asGuest(request), "/features/public", {
      schema: PublicFeatureListResponse,
      timeoutMs: TIMEOUT_MS,
      signal: request.signal,
    });
    return open.features.includes("splitCosts");
  } catch {
    return false;
  }
}

/**
 * What the page can offer this reader. Signed in: joining, when Group expenses is open to them, or
 * nothing. Signed out: an account. `groups` keeps the page from promising group expenses to an
 * account without them.
 */
async function offerFor(args: LoaderFunctionArgs): Promise<SharedGroupOffer | null> {
  const { request } = args;
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: false });
  if (accessToken) {
    // A new account has not agreed to the terms yet, so its own list is refused. Joining asks for
    // that first, so what everyone has says whether to offer it.
    const features = await loadRootFeatures(accessToken, request.signal);
    const open = features?.includes("splitCosts") ?? (await openToEveryone(request));
    return open ? { kind: "join", groups: true } : null;
  }
  return { kind: "account", groups: await openToEveryone(request) };
}

/** What `/split` draws. */
interface SharedGroupPage {
  group: SharedSplitGroupResponse;
  /** Which of the people the reader says they are, or null until they choose. */
  me: string | null;
  offer: SharedGroupOffer | null;
  marketingUrl: string;
}

const gone = (request: Request) =>
  data<{ shared: SharedGroupPage | null }>(
    { shared: null },
    { status: 404, headers: { ...NO_STORE, "Set-Cookie": clearSplitLinkCookie(request) } },
  );

/** `/split`: the shared group, to look at, with or without an account. */
export async function loadSharedGroup(args: LoaderFunctionArgs) {
  const { request, url } = args;
  const [group, offer] = await Promise.all([sharedGroup(request), offerFor(args)]);
  if (!group) {
    return gone(request);
  }
  return data<{ shared: SharedGroupPage | null }>(
    {
      shared: {
        group,
        me: personIn(group, url)?.id ?? null,
        offer,
        marketingUrl: getMarketingUrl(request.url),
      },
    },
    { headers: NO_STORE },
  );
}

/** `/split/join?me=<person>`: signs the reader in, then asks whether to join as that person. */
export async function loadJoinGroup(args: LoaderFunctionArgs) {
  const { request, url } = args;
  requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const group = await sharedGroup(request);
  const me = group && personIn(group, url);
  if (!me) {
    // No link any more, or a name that has gone: the shared page says which.
    throw redirect(SPLIT_LINK_ROUTE, { headers: NO_STORE });
  }
  return data({ group: group.name, name: me.name ?? "" }, { headers: NO_STORE });
}

/** Why joining was refused. */
function refusal(status: number, error: unknown): string {
  if (status === 409) {
    const isFull = error instanceof BackendError && error.code === "split_group_limit";
    return isFull ? SPLIT_JOIN.full : SPLIT_JOIN.taken;
  }
  return status === 429 || status === 503 ? SPLIT_JOIN.busy : SPLIT_JOIN.refused;
}

/** Joins as the person in the address, then goes straight to the group. */
export async function joinGroupAction(args: ActionFunctionArgs) {
  const { request, url } = args;
  const accessToken = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const body = JoinSplitGroupRequest.safeParse({
    token: readSplitLinkCookie(request),
    personId: url.searchParams.get("me"),
  });
  if (!body.success) {
    return redirect(SPLIT_LINK_ROUTE, { headers: NO_STORE });
  }
  try {
    const { groupId } = await backendFetch("/split-links/join", {
      accessToken,
      method: "POST",
      body: body.data,
      idempotencyKey: false,
      schema: JoinSplitGroupResponse,
    });
    return redirect(`${SPLIT_COSTS_ROUTE}/${groupId}`, {
      headers: { ...NO_STORE, "Set-Cookie": clearSplitLinkCookie(request) },
    });
  } catch (error) {
    const status = statusOf(error);
    if (![404, 409, 429, 503].includes(status)) {
      return throwRouteError(error);
    }
    return data({ error: refusal(status, error) }, { status, headers: NO_STORE });
  }
}

/**
 * Flump Plus for two on the phone (docs/audit/plans/plus-for-two-plan.md): the caller's own side of
 * it (`GET /plus-sharing`) and the writes web's Settings and `/plus/join` make. The two accounts
 * share the payment and nothing else, so nothing here says who the other person is.
 *
 * Online only, and not in the sealed offline cache. A link opens the website, so the app takes a
 * pasted one. The token is held in memory while the page is open and never saved.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  AcceptPlusInvitationResponse,
  CreatePlusInvitationResponse,
  PlusInvitationPreviewResponse,
  PlusSharingDoneResponse,
  PlusSharingResponse,
} from "@flump/api-contract";
import {
  PLUS_FOR_TWO,
  PLUS_FOR_TWO_JOIN_PROBLEM,
  PLUS_FOR_TWO_LEAVE,
  PLUS_FOR_TWO_PASTE,
  PLUS_FOR_TWO_REMOVE,
} from "@flump/copy/plusForTwo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

/** The caller's side of a plan for two. `enabled: false` (offline, or Plus closed) sends nothing. */
export function usePlusSharing({ enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.plusSharing(),
    queryFn: ({ signal }) =>
      need(api).request("/plus-sharing", { schema: PlusSharingResponse, signal }),
    enabled,
  });
}

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

type PlusSharingWrite =
  | { kind: "make" }
  | { kind: "cancel" }
  | { kind: "remove" }
  | { kind: "leave" }
  /** Asks whether a pasted link can be used, without using it up. */
  | { kind: "check"; pasted: string }
  | { kind: "accept"; token: string };

/** What a write answers: a link just made, a pasted link that can be accepted, or only "done". */
type Answer =
  | { kind: "made"; token: string; expiresAt: string }
  | { kind: "ready"; token: string; hasOwnPlus: boolean }
  | null;
type AnswerOf<Kind extends string> = Extract<Answer, { kind: Kind }>;

/** The token in a pasted link (`…/plus/join/<token>`), or null. */
const tokenInLink = (pasted: string): string | null =>
  /\/plus\/join\/([A-Za-z0-9_-]{43})\/?(?:[?#].*)?$/.exec(pasted.trim())?.[1] ?? null;

/** Thrown for text that is not a link, so nothing is sent. */
class NotALink extends Error {}

const done = { schema: PlusSharingDoneResponse } as const;

async function send(api: ApiClient, write: PlusSharingWrite): Promise<Answer> {
  switch (write.kind) {
    case "make": {
      const made = await api.request("/plus-sharing/invitations", {
        method: "POST",
        body: {},
        schema: CreatePlusInvitationResponse,
      });
      return { kind: "made", ...made };
    }
    case "cancel":
      await api.request("/plus-sharing/invitations", { method: "DELETE", ...done });
      return null;
    case "remove":
      await api.request("/plus-sharing/remove", { method: "POST", body: {}, ...done });
      return null;
    case "leave":
      await api.request("/plus-sharing/leave", { method: "POST", body: {}, ...done });
      return null;
    case "check": {
      const token = tokenInLink(write.pasted);
      if (!token) {
        throw new NotALink();
      }
      const { hasOwnPlus } = await api.request("/plus-sharing/invitations/preview", {
        method: "POST",
        body: { token },
        schema: PlusInvitationPreviewResponse,
      });
      return { kind: "ready", token, hasOwnPlus };
    }
    case "accept":
      await api.request("/plus-sharing/invitations/accept", {
        method: "POST",
        body: { token: write.token },
        schema: AcceptPlusInvitationResponse,
      });
      return null;
  }
}

/** Why a write failed, in words. A link that cannot be used never says which reason. */
function problemOf(write: PlusSharingWrite, error: unknown): string {
  if (error instanceof NotALink) {
    return PLUS_FOR_TWO_PASTE.notALink;
  }
  switch (write.kind) {
    case "make":
      return PLUS_FOR_TWO.linkFailed;
    case "cancel":
      return PLUS_FOR_TWO.cancelFailed;
    case "remove":
      return PLUS_FOR_TWO_REMOVE.failed;
    case "leave":
      return PLUS_FOR_TWO_LEAVE.failed;
    default: {
      const status = error instanceof BackendError ? error.status : undefined;
      const problem =
        PLUS_FOR_TWO_JOIN_PROBLEM[
          status === 410 ? "unusable" : status === 409 ? "already" : "busy"
        ];
      return `${problem.title}. ${problem.description}`;
    }
  }
}

export interface PlusSharingWrites {
  send: (write: PlusSharingWrite) => void;
  /** The write under way, or null. */
  running: PlusSharingWrite["kind"] | null;
  /** The link made on this page, until it is cancelled or the page closes. */
  made: AnswerOf<"made"> | null;
  /** The pasted link just checked, until the next write. */
  ready: AnswerOf<"ready"> | null;
  /** The last write that failed, and why in words. */
  problem: { kind: PlusSharingWrite["kind"]; message: string } | null;
}

/** The writes. Each reads the plan and the plan for two again, whatever the answer. */
export function usePlusSharingWrites(): PlusSharingWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const [made, setMade] = useState<PlusSharingWrites["made"]>(null);
  const mutation = useMutation({
    mutationFn: (write: PlusSharingWrite) => send(need(api), write),
    // Never kept once the page is closed: the answer can hold a link's token.
    gcTime: 0,
    onSuccess: (answer, write) => {
      if (answer?.kind === "made") {
        setMade(answer);
        // The open link from now on, so it still shows if the read that follows fails.
        queryClient.setQueryData<PlusSharingResponse>(
          queryKeys.plusSharing(),
          (held) => held && { ...held, invitation: { expiresAt: answer.expiresAt } },
        );
      } else if (write.kind === "cancel") {
        setMade(null);
      }
    },
    onSettled: (_answer, _error, write) =>
      write.kind === "check"
        ? undefined
        : Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.plusSharing() }),
            queryClient.invalidateQueries({ queryKey: queryKeys.entitlements() }),
            // Joining or leaving changes the Plus tag and the colours, which the profile carries.
            queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() }),
          ]),
  });
  const { variables } = mutation;
  return {
    send: mutation.mutate,
    running: mutation.isPending && variables ? variables.kind : null,
    made,
    ready: mutation.data?.kind === "ready" ? mutation.data : null,
    problem:
      mutation.isError && variables
        ? { kind: variables.kind, message: problemOf(variables, mutation.error) }
        : null,
  };
}

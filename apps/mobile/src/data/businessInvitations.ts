import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import type { BusinessOverviewResponse } from "@flump/api-contract";
import {
  BusinessDoneResponse,
  BusinessInvitationPreviewResponse,
  CreateBusinessInvitationResponse,
} from "@flump/api-contract";
import {
  BUSINESS_INVITE,
  BUSINESS_JOIN_PASTE,
  BUSINESS_JOIN_PROBLEM,
} from "@flump/copy/businessPeople";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApi } from "./ApiProvider";
import { isSignInTooOld, need, personPath } from "./business";
import { queryKeys } from "./queryKeys";

const Made = CreateBusinessInvitationResponse.strip();
const Preview = BusinessInvitationPreviewResponse.strip();
const Done = BusinessDoneResponse.strip();

type InvitationWrite =
  | { kind: "make"; personId: string }
  | { kind: "cancel"; personId: string }
  | { kind: "check"; pasted: string }
  | { kind: "accept"; token: string };

type Answer =
  | { kind: "made"; token: string; expiresAt: string }
  | { kind: "ready"; token: string; invitation: BusinessInvitationPreviewResponse }
  | { kind: "joined" }
  | null;
type AnswerOf<Kind extends string> = Extract<Answer, { kind: Kind }>;

const tokenInLink = (pasted: string): string | null =>
  /\/business\/join\/([A-Za-z0-9_-]{43})\/?(?:[?#].*)?$/.exec(pasted.trim())?.[1] ?? null;

class NotALink extends Error {}

async function send(api: ApiClient, write: InvitationWrite): Promise<Answer> {
  switch (write.kind) {
    case "make": {
      const made = await api.request(`${personPath(write.personId)}/invitation`, {
        method: "POST",
        body: {},
        schema: Made,
      });
      return { kind: "made", ...made };
    }
    case "cancel":
      await api.request(`${personPath(write.personId)}/invitation`, {
        method: "DELETE",
        schema: Done,
      });
      return null;
    case "check": {
      const token = tokenInLink(write.pasted);
      if (!token) {
        throw new NotALink();
      }
      const invitation = await api.request("/business/invitations/preview", {
        method: "POST",
        body: { token },
        schema: Preview,
      });
      return { kind: "ready", token, invitation };
    }
    case "accept":
      await api.request("/business/invitations/accept", {
        method: "POST",
        body: { token: write.token },
        schema: Done,
      });
      return { kind: "joined" };
  }
}

function problemOf(write: InvitationWrite, error: unknown): string {
  if (error instanceof NotALink) {
    return BUSINESS_JOIN_PASTE.notALink;
  }
  if (write.kind === "make") {
    return BUSINESS_INVITE.linkFailed;
  }
  if (write.kind === "cancel") {
    return BUSINESS_INVITE.cancelFailed;
  }
  const status = error instanceof BackendError ? error.status : undefined;
  if (write.kind === "accept" && status !== 410 && status !== 409) {
    return BUSINESS_JOIN_PASTE.joinFailed;
  }
  const problem =
    BUSINESS_JOIN_PROBLEM[status === 410 ? "unusable" : status === 409 ? "already" : "busy"];
  return `${problem.title}. ${problem.description}`;
}

export interface BusinessInvitationWrites {
  send: (write: InvitationWrite) => void;
  running: InvitationWrite["kind"] | null;
  made: AnswerOf<"made"> | null;
  ready: AnswerOf<"ready"> | null;
  problem: { kind: InvitationWrite["kind"]; message: string; signInAgain: boolean } | null;
}

export function useBusinessInvitations(onJoined?: () => void): BusinessInvitationWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const [made, setMade] = useState<BusinessInvitationWrites["made"]>(null);
  const mutation = useMutation({
    mutationFn: (write: InvitationWrite) => send(need(api), write),
    gcTime: 0,
    onSuccess: (answer, write) => {
      if (answer?.kind === "made" && write.kind === "make") {
        setMade(answer);
        queryClient.setQueryData<BusinessOverviewResponse>(
          queryKeys.business(),
          (held) =>
            held && {
              ...held,
              people: held.people.map((person) =>
                person.id === write.personId
                  ? { ...person, invitedUntil: answer.expiresAt }
                  : person,
              ),
            },
        );
      } else if (write.kind === "cancel") {
        setMade(null);
      }
    },
    onSettled: async (answer, _error, write) => {
      if (write.kind === "check") {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.business() }),
        write.kind === "accept"
          ? queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() })
          : undefined,
      ]);
      const held = queryClient.getQueryData<BusinessOverviewResponse>(queryKeys.business());
      const inOne = held?.business && held.access && held.access.role !== "owner";
      if (answer?.kind === "joined" || (write.kind === "accept" && inOne)) {
        onJoined?.();
      }
    },
  });
  const { variables, error } = mutation;
  return {
    send: mutation.mutate,
    running: mutation.isPending && variables ? variables.kind : null,
    made,
    ready: mutation.data?.kind === "ready" ? mutation.data : null,
    problem:
      mutation.isError && variables
        ? {
            kind: variables.kind,
            message: problemOf(variables, error),
            signInAgain: error instanceof BackendError && isSignInTooOld(error),
          }
        : null,
  };
}

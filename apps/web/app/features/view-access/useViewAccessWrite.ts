import { useFetcher } from "react-router";
import type { SubmitTarget } from "react-router";
import type { ViewAccessActionData, ViewAccessProblem } from "./viewAccess";

type Answered = Extract<ViewAccessActionData, { ok: true }>;

export interface ViewAccessWrite {
  pending: boolean;
  problem: ViewAccessProblem | null;
  /** What went wrong, or null. */
  error: string | null;
  /** The last answer that worked, or null. */
  answer: Answered | null;
  send: (body: SubmitTarget) => void;
}

/** One write to the page's own action: whether it is running, and what it last answered. */
export function useViewAccessWrite(): ViewAccessWrite {
  const fetcher = useFetcher<ViewAccessActionData>();
  const pending = fetcher.state !== "idle";
  const answer: ViewAccessActionData | undefined = pending ? undefined : fetcher.data;
  const failed = answer?.ok === false ? answer : null;
  return {
    pending,
    problem: failed?.problem ?? null,
    error: failed?.error ?? null,
    answer: answer?.ok ? answer : null,
    send: (body) => void fetcher.submit(body, { method: "post" }),
  };
}

/** A form's fields as the action reads them: a list is one field said several times. */
export function viewAccessBody(
  intent: string,
  fields: Record<string, ReadonlyArray<string> | string | number | null>,
): FormData {
  const body = new FormData();
  body.set("intent", intent);
  for (const [name, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one !== null) {
        body.append(name, String(one));
      }
    }
  }
  return body;
}

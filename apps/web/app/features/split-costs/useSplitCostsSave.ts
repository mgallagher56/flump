import { SPLIT_SAVED } from "@flump/copy/splitCosts";
import { useToast } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { ShouldRevalidateFunction } from "react-router";
import { useFetcher } from "react-router";
import { revalidateOnConflict } from "~/services/conflict";
import { SPLIT_REFUSED_STATUS } from "./splitCosts";
import type { SaveState, SplitCostsIntent, SplitCostsSave } from "./splitCosts";

interface ActionAnswer {
  success: boolean;
  error?: string;
  conflict?: boolean;
}

/**
 * Reads the page again after a refusal. Never when the server could not answer: that read would
 * fail too, and the error page would take the place of the form and what was typed in it.
 */
export const revalidateSplitCosts: ShouldRevalidateFunction = (args) =>
  revalidateOnConflict(args) || SPLIT_REFUSED_STATUS.has(args.actionStatus ?? 0);

/** Making and leaving a group go to another page, which says it all. */
const SAVED_WORDS: Partial<Record<SplitCostsIntent, string>> = SPLIT_SAVED;

/** Sends the page's saves to its route, one at a time, and says how the last one went. */
export function useSplitCostsSave(): { save: (request: SplitCostsSave) => void; state: SaveState } {
  const fetcher = useFetcher<ActionAnswer>();
  const { toast } = useToast();
  const lastIntent = useRef<SplitCostsIntent | null>(null);
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;

  // Each answer is a new object: count it once, in the render that brings the page's new figures.
  const [last, setLast] = useState<{ answer?: ActionAnswer; count: number }>({ count: 0 });
  if (answer && answer !== last.answer) {
    setLast({ answer, count: last.count + (answer.success ? 1 : 0) });
  }

  useEffect(() => {
    const words = lastIntent.current ? SAVED_WORDS[lastIntent.current] : undefined;
    if (last.count > 0 && words) {
      toast(words);
    }
  }, [last.count, toast]);

  const save = ({ intent, id, payload, version }: SplitCostsSave) => {
    lastIntent.current = intent;
    const form = new FormData();
    form.set("intent", intent);
    if (id !== undefined) {
      form.set("id", id);
    }
    if (payload !== undefined) {
      form.set("payload", JSON.stringify(payload));
    }
    if (version !== undefined) {
      form.set("version", version);
    }
    void fetcher.submit(form, { method: "post" });
  };

  return {
    save,
    state: {
      saving: fetcher.state !== "idle",
      error: answer && !answer.success ? (answer.error ?? null) : null,
      conflict: answer?.conflict === true,
      count: last.count,
    },
  };
}

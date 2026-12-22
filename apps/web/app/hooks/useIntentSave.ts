import { useToast } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { VERSION_FIELD } from "~/services/conflict";

/** What a form on a page asks the page's own action to do. */
export interface IntentSave<Intent extends string> {
  intent: Intent;
  /** The record it is about. */
  id?: string;
  payload?: unknown;
  /** The `updatedAt` of the record as last read, for an edit. */
  version?: string;
}

/** Where the last save got to. `count` goes up by one each time a save finishes well. */
export interface SaveState {
  saving: boolean;
  error: string | null;
  /** The save was refused because the record had changed: the page now has the latest. */
  conflict: boolean;
  /** An add was refused because its key was saved before, with other details. */
  keyUsed: boolean;
  /** Goes up by one each time a save is answered, well or not. */
  answers: number;
  count: number;
}

interface ActionAnswer {
  success: boolean;
  error?: string;
  conflict?: boolean;
  keyUsed?: boolean;
}

/**
 * Sends a page's saves to its route, one at a time, and says how the last one went. `savedWords` is
 * the toast for each intent that stays on the page.
 */
export function useIntentSave<Intent extends string>(
  savedWords: Partial<Record<Intent, string>>,
): { save: (request: IntentSave<Intent>) => void; state: SaveState } {
  const fetcher = useFetcher<ActionAnswer>();
  const { toast } = useToast();
  const lastWords = useRef<string | undefined>(undefined);
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;

  // Each answer is a new object: count it once, in the render that brings the page's new figures.
  const [last, setLast] = useState<{ answer?: ActionAnswer; count: number; answers: number }>({
    count: 0,
    answers: 0,
  });
  if (answer && answer !== last.answer) {
    setLast({
      answer,
      count: last.count + (answer.success ? 1 : 0),
      answers: last.answers + 1,
    });
  }

  useEffect(() => {
    if (last.count > 0 && lastWords.current) {
      toast(lastWords.current);
    }
  }, [last.count, toast]);

  const save = ({ intent, id, payload, version }: IntentSave<Intent>) => {
    lastWords.current = savedWords[intent];
    const form = new FormData();
    form.set("intent", intent);
    if (id !== undefined) {
      form.set("id", id);
    }
    if (payload !== undefined) {
      form.set("payload", JSON.stringify(payload));
    }
    if (version !== undefined) {
      form.set(VERSION_FIELD, version);
    }
    void fetcher.submit(form, { method: "post" });
  };

  return {
    save,
    state: {
      saving: fetcher.state !== "idle",
      error: answer && !answer.success ? (answer.error ?? null) : null,
      conflict: answer?.conflict === true,
      keyUsed: answer?.keyUsed === true,
      count: last.count,
      answers: last.answers,
    },
  };
}

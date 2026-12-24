import type { LegalDocumentKey, LegalDocumentResponse } from "@flump/api-contract";
import { useEffect, useState } from "react";
import { useApi } from "../../data/ApiProvider";
import { fetchLegalDocument } from "../../data/terms";

type Answer =
  | { readonly key: LegalDocumentKey; readonly document: LegalDocumentResponse }
  | { readonly key: LegalDocumentKey; readonly document: null };

export interface LegalDocumentRead {
  /** Null while it loads, or when it could not be read. */
  readonly document: LegalDocumentResponse | null;
  readonly failed: boolean;
  readonly reload: () => void;
}

/**
 * One legal document's words, read each time the reader opens it. Plain state, not the query cache:
 * a person must never agree after reading an old copy.
 */
export function useLegalDocument(key: LegalDocumentKey): LegalDocumentRead {
  const api = useApi();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!api) {
      return;
    }
    const controller = new AbortController();
    const settle = (document: LegalDocumentResponse | null) => {
      if (!controller.signal.aborted) {
        setAnswer({ key, document });
      }
    };
    fetchLegalDocument(api, key, controller.signal).then(settle, () => settle(null));
    return () => controller.abort();
  }, [api, key, attempt]);
  // An answer about the document shown before is no answer about this one.
  const current = answer?.key === key ? answer : null;
  return {
    document: current?.document ?? null,
    failed: !api || current?.document === null,
    reload: () => {
      setAnswer(null);
      setAttempt((n) => n + 1);
    },
  };
}

import { ExchangeRatesResponse } from "@flump/api-contract";
import type { RatesLookup } from "@flump/finance-engine/split-costs";
import { useEffect, useState } from "react";
import { apiFetch } from "~/services/api-client";

/** The server gives its source four seconds, so this is long enough for its answer either way. */
const TIMEOUT_MS = 6000;

/**
 * The exchange rates for a day, asked from the browser as a form needs them. "looking" until
 * the answer is in; null while no day is asked for, and when the rates cannot be had. A day is
 * asked for once while the form is open, so a rate it shows never changes by itself.
 */
export function useDayRates(day: string | null): RatesLookup {
  const [answers, setAnswers] = useState<Readonly<Record<string, RatesLookup>>>({});
  const answered = day === null || day in answers;
  useEffect(() => {
    if (answered) {
      return;
    }
    const controller = new AbortController();
    const settle = (lookup: RatesLookup) => {
      if (!controller.signal.aborted) {
        setAnswers((now) => ({ ...now, [day]: lookup }));
      }
    };
    apiFetch(`/exchange-rates/${day}`, {
      schema: ExchangeRatesResponse,
      signal: controller.signal,
      timeoutMs: TIMEOUT_MS,
    })
      .then(settle)
      .catch(() => settle(null));
    return () => controller.abort();
  }, [answered, day]);
  if (day === null) {
    return null;
  }
  return answered ? (answers[day] ?? null) : "looking";
}

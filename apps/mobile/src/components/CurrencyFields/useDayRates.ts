import type { RatesLookup } from "@flump/finance-engine/split-costs";
import { useEffect, useState } from "react";

export type LoadDayRates = (day: string) => Promise<RatesLookup>;

const noRates: LoadDayRates = async () => null;

/**
 * The exchange rates for a day, asked for as the cost form needs them. "looking" until the answer
 * is in; null while no day is asked for, with no connection (no `load`), and when the rates cannot
 * be had. A day is settled once while the form is open, so a rate it shows never changes by itself,
 * not even when the signal comes or goes. `load` never fails: it answers null.
 */
export function useDayRates(load: LoadDayRates | undefined, day: string | null): RatesLookup {
  const [answers, setAnswers] = useState<Readonly<Record<string, RatesLookup>>>({});
  const answered = day === null || day in answers;
  useEffect(() => {
    if (answered) {
      return;
    }
    let wanted = true;
    void (load ?? noRates)(day).then((lookup) => {
      if (wanted) {
        setAnswers((now) => ({ ...now, [day]: lookup }));
      }
    });
    return () => {
      wanted = false;
    };
  }, [answered, load, day]);
  if (day === null) {
    return null;
  }
  return answered || !load ? (answers[day] ?? null) : "looking";
}

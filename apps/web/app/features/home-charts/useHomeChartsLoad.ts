import { useEffect, useState } from "react";
import type { HomeChartsLoad } from "./homeCharts.server";

const HOME_CHARTS_PATH = "/app/home-charts";

const isChartsAnswer = (answer: unknown): answer is HomeChartsLoad =>
  typeof answer === "object" &&
  answer !== null &&
  "chartData" in answer &&
  "canCustomise" in answer;

const loadCharts = async (signal: AbortSignal): Promise<HomeChartsLoad> => {
  const response = await fetch(HOME_CHARTS_PATH, { signal });
  if (!response.ok) {
    throw new Error(`Charts answered ${response.status}`);
  }
  const answer: unknown = await response.json();
  if (!isChartsAnswer(answer)) {
    throw new Error("Charts answered something else");
  }
  return answer;
};

/**
 * The figures behind Home's charts, fetched once the page has drawn. Asked for again when `basis`
 * changes: what net worth counts, which is the one thing Home itself can change about them.
 */
export function useHomeChartsLoad(isOn: boolean, basis: string) {
  const [load, setLoad] = useState<HomeChartsLoad | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    if (!isOn) {
      return;
    }
    const controller = new AbortController();
    loadCharts(controller.signal).then(
      (charts) => {
        setLoad(charts);
        setHasFailed(false);
      },
      () => {
        if (!controller.signal.aborted) {
          setHasFailed(true);
        }
      },
    );
    return () => controller.abort();
  }, [isOn, basis]);
  return { load, hasFailed: hasFailed && load === null };
}

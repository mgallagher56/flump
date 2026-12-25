import { HOME_CHARTS } from "@flump/copy/homeCharts";
import { InlineAlert } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { HomeChartsLoad } from "../../homeCharts.server";
import { HomeChartsSection } from "../HomeChartsSection/HomeChartsSection";

export interface HomeChartsProps {
  /** Home already carries its one projection notice for its cards. */
  pageHasNotice: boolean;
}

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
 * The charts on Home, fetched with their figures once the page has drawn. Asked for again when the
 * person changes what net worth counts, which is the one thing Home itself can change about them.
 */
export const HomeCharts: FC<HomeChartsProps> = ({ pageHasNotice }) => {
  const { profile, updateProfile } = useUserProfile();
  const [loaded, setLoaded] = useState<HomeChartsLoad | null>(null);
  const [failed, setFailed] = useState(false);
  const { netWorthCountsProperty, netWorthCountsStudentLoan, netWorthCountsPension } = profile;
  const basis = [netWorthCountsProperty, netWorthCountsStudentLoan, netWorthCountsPension].join();
  useEffect(() => {
    const controller = new AbortController();
    loadCharts(controller.signal).then(
      (charts) => {
        setLoaded(charts);
        setFailed(false);
      },
      () => {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      },
    );
    return () => controller.abort();
  }, [basis]);

  if (!loaded) {
    return failed ? <InlineAlert tone="danger">{HOME_CHARTS.loadFailed}</InlineAlert> : null;
  }
  return (
    <HomeChartsSection
      canCustomise={loaded.canCustomise}
      data={loaded.chartData}
      pageHasNotice={pageHasNotice}
      saved={{ homeCharts: profile.homeCharts, homeDefaultCharts: profile.homeDefaultCharts }}
      onSave={(change) => updateProfile(change)}
    />
  );
};

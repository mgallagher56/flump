// @vitest-environment node

import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import {
  differenceSentence,
  FORECAST_COPY,
  forecastSummary,
} from "./components/ForecastComparison/ForecastComparison";
import { HISTORY_COPY } from "./components/SnapshotHistoryPage/SnapshotHistoryPage";

/**
 * The mobile net worth history's "Show recorded against estimate" says what web's says (E30 v2 V4
 * on the phone). The app keeps those words in `apps/mobile/src/copy/historyForecast.ts`; this test,
 * run by web's suite so a web-only change fails at once, pins them to web's own.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileForecast {
  FORECAST_COPY: Record<string, string>;
  differenceSentence(sizeText: string, size: number, monthName: string): string;
  forecastSummary(monthName: string, recorded: string, estimate: string): string;
}

async function mobile(): Promise<MobileForecast> {
  const words: MobileForecast = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/historyForecast.ts", MOBILE_SRC))
  );
  return words;
}

describe("the mobile recorded against estimate says what web's says", () => {
  it("the fixed words and the drawer", async () => {
    const m = await mobile();
    for (const [key, words] of Object.entries(FORECAST_COPY)) {
      expect([key, m.FORECAST_COPY[key]]).toEqual([key, words]);
    }
    expect(m.FORECAST_COPY.show).toBe(HISTORY_COPY.showForecast);
    // The phone's drawer closes with the same words, Show turned to Hide.
    expect(m.FORECAST_COPY.hide).toBe(HISTORY_COPY.showForecast.replace(/^Show/, "Hide"));
    // Web's legend label.
    expect(m.FORECAST_COPY.keyLabel).toBe("Lines on the chart");
  });

  it("the difference and summary sentences, either way and at zero", async () => {
    const m = await mobile();
    for (const size of [120, 0]) {
      expect(m.differenceSentence("£120", size, "March 2026")).toBe(
        differenceSentence("£120", size, "March 2026"),
      );
    }
    expect(m.forecastSummary("March 2026", "£1,850", "£1,800")).toBe(
      forecastSummary("March 2026", "£1,850", "£1,800"),
    );
  });
});

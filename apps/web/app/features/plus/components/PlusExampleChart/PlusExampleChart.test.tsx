import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";

const file = vi.hoisted(() => ({ fails: false }));
vi.mock("~/features/home-charts/fetchExampleHomeChart", async (original) => {
  const real = await original<typeof import("~/features/home-charts/fetchExampleHomeChart")>();
  return {
    fetchExampleHomeChart: () =>
      file.fails ? Promise.reject(new Error("offline")) : real.fetchExampleHomeChart(),
  };
});

import { fetchExampleHomeChart } from "~/features/home-charts/fetchExampleHomeChart";
import { PlusExampleChart } from "./PlusExampleChart";

// Its first load can outlast a query's one second on a busy machine, so it is not timed.
beforeAll(async () => {
  await fetchExampleHomeChart();
});

afterEach(() => {
  file.fails = false;
});

describe("<PlusExampleChart />", () => {
  it("draws the example household's chart once its file is here", async () => {
    render(<PlusExampleChart type="inAndOut" />);
    expect(
      await screen.findByRole("heading", { level: 3, name: /left over a month until/ }),
    ).toBeDefined();
  });

  it("names the chart when its file cannot be fetched, rather than leave an empty card", async () => {
    file.fails = true;
    render(<PlusExampleChart headingLevel="h2" type="inAndOut" />);
    expect(await screen.findByRole("heading", { level: 2, name: "In and out" })).toBeDefined();
  });
});

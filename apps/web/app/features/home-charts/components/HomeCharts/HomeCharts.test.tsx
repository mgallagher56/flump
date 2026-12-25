import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { HomeCharts } from "./HomeCharts";

const answer = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", answer);

const show = () =>
  render(<HomeCharts pageHasNotice />, {
    wrapper: withRootLoader({ userProfile: { id: "p", updatedAt: "2026-12-24T12:00:00Z" } }),
  });

describe("HomeCharts", () => {
  afterEach(() => answer.mockReset());

  it("asks for the figures and draws the charts", async () => {
    answer.mockResolvedValue(Response.json({ chartData: exampleHomeCharts(), canCustomise: true }));
    show();
    expect(await screen.findByRole("heading", { name: "Charts" })).toBeDefined();
    expect(answer.mock.calls[0]?.[0]).toBe("/app/home-charts");
  });

  it("says so when they cannot be loaded, and leaves the rest of Home alone", async () => {
    answer.mockResolvedValue(new Response(null, { status: 503 }));
    show();
    expect(await screen.findByText(/We could not load your charts/)).toBeDefined();
  });
});

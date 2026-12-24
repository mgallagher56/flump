// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { forgetRootFeatures } from "~/services/root-features.server";
import { loadHomeApps } from "./waitingApps.server";

const app = (id: number, status: string) => ({
  id: `00000000-0000-4000-8000-00000000000${id}`,
  clientId: `client-${id}`,
  clientName: `App ${id}`,
  status,
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-12-20T10:00:00.000Z",
  approvedAt: null,
  revokedAt: null,
  updatedAt: "2026-12-20T10:00:00.000Z",
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const answer = (features: Array<string>, connections: () => Response) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) =>
      String(input instanceof Request ? input.url : input).includes("/mcp-connections")
        ? connections()
        : json({ features }),
    );

describe("loadHomeApps", () => {
  beforeEach(forgetRootFeatures);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives only the apps that wait for approval", async () => {
    answer(["connectAi"], () => json([app(1, "approved"), app(2, "pending")]));
    const { waiting, hasApproved } = await loadHomeApps("token-a");
    expect(waiting?.map((a) => a.clientName)).toEqual(["App 2"]);
    expect(hasApproved).toBe(true);
  });

  it("says when no app is approved, so Home can offer to bring figures in", async () => {
    answer(["connectAi"], () => json([app(1, "revoked")]));
    expect(await loadHomeApps("token-d")).toEqual({
      waiting: [],
      hasApproved: false,
      features: ["connectAi"],
    });
  });

  it("asks for nothing while Connect AI is closed", async () => {
    const fetchSpy = answer(["budget"], () => json([app(2, "pending")]));
    expect(await loadHomeApps("token-b")).toEqual({
      waiting: [],
      hasApproved: false,
      features: ["budget"],
    });
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes("mcp"))).toBe(false);
  });

  it("says when they cannot be read, so Home opens and the browser reads them", async () => {
    const fetchSpy = answer(["connectAi"], () => json({}, 503));
    expect(await loadHomeApps("token-c")).toEqual({
      waiting: null,
      hasApproved: null,
      features: ["connectAi"],
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

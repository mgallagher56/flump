// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const getAuthSession = vi.fn<() => Promise<{ accessToken: string | null }>>();
vi.mock("~/utils/auth.server", () => ({ getAuthSession: () => getAuthSession() }));

import { apiConfig } from "~/config.server";
import { yearPackDownload } from "./yearPack.server";

const ask = async (search: string, upstream = new Response("PK", { status: 200 })) => {
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(upstream);
  const url = new URL(`http://localhost/app/business/year-pack${search}`);
  const res = await yearPackDownload(
    {
      request: new Request(url, { headers: { "X-Flump-Request": "1" } }),
      url,
      pattern: url.pathname,
      params: {},
      context: new RouterContextProvider(),
    },
    { fetchImpl },
  );
  return { res, fetchImpl };
};

describe("the year pack route", () => {
  beforeEach(() => {
    getAuthSession.mockResolvedValue({ accessToken: "tok" });
  });

  it("streams the pack for the days asked for, under a name with the last one", async () => {
    const { res, fetchImpl } = await ask("?from=2026-01-01&to=2026-12-31");
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      `${apiConfig.apiBaseUrl}/business/year-pack?from=2026-01-01&to=2026-12-31`,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/zip");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="business-year-pack-2026-12-31.zip"',
    );
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.text()).toBe("PK");
  });

  it.each([
    "",
    "?from=2026-01-01",
    "?from=2026-12-31&to=2026-01-01",
    "?from=2026-01-01&to=2026-12-31&a=1",
  ])("asks the backend for nothing with %j", async (search) => {
    const { res, fetchImpl } = await ask(search);
    expect(res.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("needs a session", async () => {
    getAuthSession.mockResolvedValue({ accessToken: null });
    expect((await ask("?from=2026-01-01&to=2026-12-31")).res.status).toBe(401);
  });
});

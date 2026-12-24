// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { isGroupExpensesOpen } from "../src/utils/openAreas";
import { fetchOpenAreas, provideOpenAreas, writeOpenAreas } from "./openAreas";
import type { Retry } from "./openAreas";

/** A fetch that records the URL it was asked for and answers `body` with `status`. */
function answering(body: unknown, status = 200) {
  const asked: Array<string> = [];
  const fetchImpl = async (url: string) => {
    asked.push(url);
    return Response.json(body, { status });
  };
  return { asked, fetchImpl };
}

const unreachable = async (): Promise<Response> => {
  throw new TypeError("fetch failed");
};

/** Retries without waiting, and records the waits. */
function retrying(attempts: number) {
  const waits: Array<number> = [];
  const retry: Retry = {
    attempts,
    intervalMs: 10,
    sleep: async (ms) => {
      waits.push(ms);
    },
  };
  return { waits, retry };
}
const once = retrying(1).retry;

const tempFile = () =>
  path.join(fs.mkdtempSync(path.join(os.tmpdir(), "open-areas-")), "dist", "open-areas.json");

describe("fetchOpenAreas", () => {
  it("is null with no backend set, and reads nothing", async () => {
    const { asked, fetchImpl } = answering({ features: [] });
    await expect(fetchOpenAreas({}, fetchImpl)).resolves.toBeNull();
    await expect(fetchOpenAreas({ FLUMP_API_URL: "  " }, fetchImpl)).resolves.toBeNull();
    expect(asked).toEqual([]);
  });

  it("reads the public list from the backend's origin, with or without a trailing slash", async () => {
    const { asked, fetchImpl } = answering({ features: ["pay", "budget"] });
    await expect(
      fetchOpenAreas({ FLUMP_API_URL: "https://api.flump.test/" }, fetchImpl),
    ).resolves.toEqual(["pay", "budget"]);
    await fetchOpenAreas({ FLUMP_API_URL: "https://api.flump.test" }, fetchImpl);
    expect(asked).toEqual([
      "https://api.flump.test/v1/features/public",
      "https://api.flump.test/v1/features/public",
    ]);
  });

  it("fails the build when the list cannot be read, rather than guessing", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    await expect(fetchOpenAreas(env, answering({}, 503).fetchImpl, once)).rejects.toThrow(
      "HTTP 503",
    );
    await expect(fetchOpenAreas(env, unreachable, once)).rejects.toThrow("fetch failed");
  });

  it("waits for a backend that is not serving the route yet, then reads the list", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    const answers = [
      () => Response.json({}, { status: 404 }),
      () => Response.json({}, { status: 502 }),
      () => {
        throw new TypeError("fetch failed");
      },
      () => Response.json({ features: ["pay"] }),
    ];
    const fetchImpl = async () => {
      const next = answers.shift();
      if (!next) {
        throw new Error("asked more times than answered");
      }
      return next();
    };
    const { waits, retry } = retrying(5);
    await expect(fetchOpenAreas(env, fetchImpl, retry)).resolves.toEqual(["pay"]);
    expect(waits).toEqual([10, 10, 10]);
  });

  it("still fails loudly with the last answer when the route never appears", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    const { waits, retry } = retrying(3);
    await expect(fetchOpenAreas(env, answering({}, 404).fetchImpl, retry)).rejects.toThrow(
      "HTTP 404",
    );
    expect(waits).toHaveLength(2);
  });

  it("does not retry an answer a wait cannot fix", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    const { waits, retry } = retrying(5);
    await expect(fetchOpenAreas(env, answering({}, 401).fetchImpl, retry)).rejects.toThrow(
      "HTTP 401",
    );
    await expect(fetchOpenAreas(env, answering(null).fetchImpl, retry)).rejects.toThrow(
      "not a list of area keys",
    );
    expect(waits).toEqual([]);
  });

  it("leaves out a key this build does not know, and keeps the rest", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    const { fetchImpl } = answering({ features: ["pay", "notAnAreaYet"], extra: true });
    await expect(fetchOpenAreas(env, fetchImpl)).resolves.toEqual(["pay"]);
  });

  it("fails the build on an answer that is not a list of area keys", async () => {
    const env = { FLUMP_API_URL: "https://api.flump.test" };
    const wrong = [{ features: ["pay", 7] }, { areas: ["pay"] }, ["pay"], null];
    for (const body of wrong) {
      await expect(fetchOpenAreas(env, answering(body).fetchImpl)).rejects.toThrow(
        "not a list of area keys",
      );
    }
  });
});

describe("writeOpenAreas", () => {
  it("writes the list for the bundles, and null over a list left by an earlier build", async () => {
    const file = tempFile();
    const { fetchImpl } = answering({ features: ["pay"] });
    await writeOpenAreas({ FLUMP_API_URL: "https://api.flump.test" }, fetchImpl, file);
    expect(fs.readFileSync(file, "utf8")).toBe('["pay"]\n');
    await writeOpenAreas({}, fetchImpl, file);
    expect(fs.readFileSync(file, "utf8")).toBe("null\n");
  });

  it("leaves no file when the read fails", async () => {
    const file = tempFile();
    await expect(
      writeOpenAreas({ FLUMP_API_URL: "https://api.flump.test" }, unreachable, file, once),
    ).rejects.toThrow();
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe("provideOpenAreas", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives server code the build's list, and closes every switch without one", async () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    const file = tempFile();
    const { fetchImpl } = answering({ features: ["splitCosts"] });
    await writeOpenAreas({ FLUMP_API_URL: "https://api.flump.test" }, fetchImpl, file);
    provideOpenAreas(file);
    expect(isGroupExpensesOpen()).toBe(true);
    provideOpenAreas(tempFile());
    expect(isGroupExpensesOpen()).toBe(false);
  });
});

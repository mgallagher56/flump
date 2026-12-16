// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { fetchOpenAreas, writeOpenAreas } from "./openAreas";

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

const tempFile = () =>
  path.join(fs.mkdtempSync(path.join(os.tmpdir(), "open-areas-")), "dist", "open-areas.json");

describe("fetchOpenAreas", () => {
  it("is null with no backend set, so every area shows as open, and reads nothing", async () => {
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
    await expect(fetchOpenAreas(env, answering({}, 503).fetchImpl)).rejects.toThrow("HTTP 503");
    await expect(fetchOpenAreas(env, unreachable)).rejects.toThrow("fetch failed");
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
      writeOpenAreas({ FLUMP_API_URL: "https://api.flump.test" }, unreachable, file),
    ).rejects.toThrow();
    expect(fs.existsSync(file)).toBe(false);
  });
});

import { describe, expect, it, vi } from "vite-plus/test";
import { CIMD_MAX_BYTES, cleanClientName, fetchCimdClientName } from "./cimd-client-name";
import type { CimdFetch } from "./cimd-client-name";

const CLIENT = "https://claude.example/oauth/client.json";
const HOSTS = new Set(["claude.example"]);

const answering = (body: unknown, init: ResponseInit = {}) =>
  vi.fn<CimdFetch>(
    async () => new Response(typeof body === "string" ? body : JSON.stringify(body), init),
  );

describe("fetchCimdClientName", () => {
  it("reads client_name from an allow-listed host's document, without following redirects", async () => {
    const fetchImpl = answering({ client_id: CLIENT, client_name: "  Claude\u0000 Web  " });
    await expect(fetchCimdClientName(CLIENT, HOSTS, fetchImpl)).resolves.toBe("Claude Web");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(CLIENT);
    expect(init).toMatchObject({ method: "GET", redirect: "error" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("fetches nothing without an allow-list, for a host not on it, or for a DCR client id", async () => {
    const fetchImpl = answering({ client_id: CLIENT, client_name: "Claude" });
    await expect(fetchCimdClientName(CLIENT, null, fetchImpl)).resolves.toBeNull();
    await expect(
      fetchCimdClientName("https://evil.example/c.json", HOSTS, fetchImpl),
    ).resolves.toBeNull();
    await expect(fetchCimdClientName("client_01ABC", HOSTS, fetchImpl)).resolves.toBeNull();
    await expect(
      fetchCimdClientName("http://claude.example/c.json", HOSTS, fetchImpl),
    ).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("is null when the document names another client, or has no usable name", async () => {
    for (const body of [
      { client_id: "https://claude.example/other.json", client_name: "Claude" },
      { client_id: CLIENT },
      { client_id: CLIENT, client_name: 42 },
      { client_id: CLIENT, client_name: "   " },
      [CLIENT],
      "not json",
    ]) {
      await expect(fetchCimdClientName(CLIENT, HOSTS, answering(body))).resolves.toBeNull();
    }
  });

  it("is null for a failed answer, a thrown fetch and a body over the cap", async () => {
    await expect(
      fetchCimdClientName(CLIENT, HOSTS, answering({ client_id: CLIENT }, { status: 404 })),
    ).resolves.toBeNull();
    const throwing = vi.fn<CimdFetch>(async () => {
      throw new TypeError("redirect");
    });
    await expect(fetchCimdClientName(CLIENT, HOSTS, throwing)).resolves.toBeNull();
    const padding = "x".repeat(CIMD_MAX_BYTES);
    await expect(
      fetchCimdClientName(
        CLIENT,
        HOSTS,
        answering({ client_id: CLIENT, client_name: "Claude", padding }),
      ),
    ).resolves.toBeNull();
    // Just under the cap is read.
    const body = JSON.stringify({ client_id: CLIENT, client_name: "Claude", p: "" });
    const fits = "y".repeat(CIMD_MAX_BYTES - body.length);
    await expect(
      fetchCimdClientName(
        CLIENT,
        HOSTS,
        answering({ client_id: CLIENT, client_name: "Claude", p: fits }),
      ),
    ).resolves.toBe("Claude");
  });
});

describe("cleanClientName", () => {
  it("caps the name at 64 characters and folds whitespace and control characters", () => {
    expect(cleanClientName("a".repeat(70))).toBe("a".repeat(64));
    expect(cleanClientName("Chat\n\tApp\u202e")).toBe("Chat App");
    expect(cleanClientName(null)).toBeNull();
  });
});

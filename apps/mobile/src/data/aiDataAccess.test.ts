import { BackendError } from "@flump/api-client";
import { etagFor } from "@flump/api-contract";
import { fetchAiDataAccess, isStaleAiDataAccessSave, saveAiDataAccess } from "./aiDataAccess";
import { fakeApi } from "./fakeApi";
import { CACHED_READS } from "./offlineCache";

const AT = "2026-12-20T10:00:00.000Z";
const SAVED = { dataSets: ["budget"], showPersonalDetails: false, version: 2, updatedAt: AT };

describe("aiDataAccess data door", () => {
  it("reads the saved choices", async () => {
    const api = fakeApi({ "GET /ai-data-access": () => SAVED });
    await expect(fetchAiDataAccess(api.client)).resolves.toEqual(SAVED);
  });

  it("saves the whole choice with the version read, in the body and as If-Match", async () => {
    const api = fakeApi({ "PUT /ai-data-access": () => ({ ...SAVED, version: 3 }) });
    const saved = await saveAiDataAccess(api.client, SAVED, {
      dataSets: ["profile", "accounts"],
      showPersonalDetails: true,
    });
    expect(saved.version).toBe(3);
    expect(api.calls).toEqual([
      {
        method: "PUT",
        path: "/ai-data-access",
        // In settings order, as the contract puts it.
        body: { dataSets: ["accounts", "profile"], showPersonalDetails: true, version: 2 },
        ifMatch: etagFor(AT),
      },
    ]);
  });

  it("sends no If-Match before the first save", async () => {
    const api = fakeApi({ "PUT /ai-data-access": () => ({ ...SAVED, version: 1 }) });
    await saveAiDataAccess(
      api.client,
      { version: 0, updatedAt: null },
      { dataSets: ["budget"], showPersonalDetails: false },
    );
    expect(api.calls[0]).not.toHaveProperty("ifMatch");
    expect(api.calls[0]?.body).toEqual({
      dataSets: ["budget"],
      showPersonalDetails: false,
      version: 0,
    });
  });

  it("knows a stale save: 412, or 409 conflict, and nothing else", () => {
    const conflict = new BackendError("client", "/ai-data-access", 409);
    conflict.code = "conflict";
    expect(isStaleAiDataAccessSave(new BackendError("client", "/ai-data-access", 412))).toBe(true);
    expect(isStaleAiDataAccessSave(conflict)).toBe(true);
    expect(isStaleAiDataAccessSave(new BackendError("client", "/ai-data-access", 409))).toBe(false);
    expect(isStaleAiDataAccessSave(new BackendError("server", "/ai-data-access", 500))).toBe(false);
  });

  it("is never cached for offline reading", () => {
    expect(Object.keys(CACHED_READS).some((k) => /ai-?data/i.test(k))).toBe(false);
  });
});

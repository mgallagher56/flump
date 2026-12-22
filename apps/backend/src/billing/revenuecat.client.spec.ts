import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../testing/caught";
import { RevenueCatApiClient, RevenueCatApiError, revenueCatApiConfig } from "./revenuecat.client";

const secretKey = ["sk", randomBytes(6).toString("hex")].join("_");
const CUSTOMERS = "https://api.revenuecat.com/v2/projects/proj1a2b/customers";
const USER = ["user", "rc", "erased"].join("_");

/** A client whose calls answer the given statuses in turn. */
function clientAnswering(...statuses: Array<number>) {
  const fetchFn = vi.fn(async (_input: string, _init: RequestInit) => {
    const status = statuses.shift();
    if (status === undefined) {
      throw new Error("unexpected call");
    }
    return new Response(JSON.stringify({ object: "customer", id: USER }), { status });
  });
  const calls = () => fetchFn.mock.calls.map(([url, init]) => `${init.method} ${url}`);
  return {
    client: new RevenueCatApiClient({ secretKey, projectId: "proj1a2b" }, fetchFn),
    fetchFn,
    calls,
  };
}

describe("revenueCatApiConfig", () => {
  it("needs both variables, trimmed and not blank", () => {
    expect(
      revenueCatApiConfig({
        REVENUECAT_SECRET_KEY: ` ${secretKey} `,
        REVENUECAT_PROJECT_ID: " proj1a2b ",
      }),
    ).toEqual({ secretKey, projectId: "proj1a2b" });
    expect(revenueCatApiConfig({ REVENUECAT_SECRET_KEY: secretKey })).toBeNull();
    expect(revenueCatApiConfig({ REVENUECAT_PROJECT_ID: "proj1a2b" })).toBeNull();
    expect(
      revenueCatApiConfig({ REVENUECAT_SECRET_KEY: " ", REVENUECAT_PROJECT_ID: "proj1a2b" }),
    ).toBeNull();
  });
});

describe("RevenueCatApiClient.deleteCustomer", () => {
  it("sends one authorised DELETE for the customer, with the id encoded, and reports a request", async () => {
    const { client, fetchFn } = clientAnswering(200);
    await expect(client.deleteCustomer("user/a b")).resolves.toBe("requested");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(`${CUSTOMERS}/user%2Fa%20b`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: expect.any(AbortSignal),
    });
  });

  it("believes a 404 only once the project itself answers, and asks that once", async () => {
    const { client, calls } = clientAnswering(404, 200, 404);
    await expect(client.deleteCustomer(USER)).resolves.toBe("gone");
    await expect(client.deleteCustomer(USER)).resolves.toBe("gone");
    expect(calls()).toEqual([
      `DELETE ${CUSTOMERS}/${USER}`,
      `GET ${CUSTOMERS}?limit=1`,
      `DELETE ${CUSTOMERS}/${USER}`,
    ]);
  });

  it("needs no project check after an accepted deletion", async () => {
    const { client, calls } = clientAnswering(200, 404);
    await client.deleteCustomer(USER);
    await expect(client.deleteCustomer(USER)).resolves.toBe("gone");
    expect(calls()).toEqual([`DELETE ${CUSTOMERS}/${USER}`, `DELETE ${CUSTOMERS}/${USER}`]);
  });

  it("fails, not gone, when the project id is wrong", async () => {
    const { client } = clientAnswering(404, 404);
    const error = await caught(client.deleteCustomer(USER), RevenueCatApiError);
    expect(error.message).toBe("project not readable, check REVENUECAT_PROJECT_ID");
    expect(error.status).toBe(404);
  });

  it.each([401, 403, 423, 429, 500])(
    "fails on %i with the status and nothing else",
    async (status) => {
      const { client } = clientAnswering(status);
      const error = await caught(client.deleteCustomer(USER), RevenueCatApiError);
      expect(error.status).toBe(status);
      expect(error.message).toBe("customer deletion refused");
    },
  );

  it("fails without the cause when RevenueCat cannot be reached", async () => {
    const client = new RevenueCatApiClient({ secretKey, projectId: "proj1a2b" }, async () => {
      throw new Error(`connect failed for ${USER}`);
    });
    const error = await caught(client.deleteCustomer(USER), RevenueCatApiError);
    expect(error.message).toBe("RevenueCat could not be reached");
    expect(error.status).toBeUndefined();
  });
});

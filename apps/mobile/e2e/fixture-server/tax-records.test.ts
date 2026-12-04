/**
 * @jest-environment node
 */
/**
 * The fixture server's tax records (E12 S13): `GET /v1/tax-records` one row a page with
 * `X-Next-Cursor`, and `POST`, `PATCH` (with `If-Match`) and `DELETE`, checked with the contract's
 * strict schemas as the backend does and kept until a reset, so the Self Assessment flow sees its
 * own change.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  DeleteTaxRecordResponse,
  ErrorResponse,
  etagFor,
  TaxRecordListResponse,
  TaxRecordResponse,
} from "@flump/api-contract";
import { parseBody, stringField } from "./parse-body";
import { startFixtureServer } from "./server";
import type { FixtureServer } from "./server";
import { newSigningKey } from "./tokens";

const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_tax";
const REDIRECT = "flump://auth/callback";
const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({ port: 0, clientId: CLIENT_ID, now: () => NOW, signingKey });
  server.setScenario({ data: "self-employed" });
});

afterEach(async () => {
  await server.close();
});

/** Signs in through the stand-in; returns a fetch with the access token. */
async function signedIn() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: "code",
    provider: "authkit",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  });
  const auth = await fetch(`${server.origin}/user_management/authorize?${query}`, {
    redirect: "manual",
  });
  const code = new URL(auth.headers.get("location") ?? "").searchParams.get("code") ?? "";
  const tokens = await fetch(`${server.origin}/user_management/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
    }),
  });
  const access_token = stringField(await tokens.json(), "access_token");
  return (path: string, init: { method?: string; body?: unknown; ifMatch?: string } = {}) =>
    fetch(`${server.origin}${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${access_token}`,
        ...(init.body !== undefined && { "content-type": "application/json" }),
        ...(init.ifMatch && { "if-match": init.ifMatch }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
}

type Api = Awaited<ReturnType<typeof signedIn>>;

/** Every page of `GET /v1/tax-records`, as the app reads it, and how many pages it took. */
async function allRows(api: Api) {
  const rows: TaxRecordListResponse = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const res: Response = await api(`/v1/tax-records${cursor ? `?cursor=${cursor}` : ""}`);
    expect(res.status).toBe(200);
    rows.push(...TaxRecordListResponse.parse(await res.json()));
    cursor = res.headers.get("x-next-cursor");
    pages += 1;
  } while (cursor !== null && pages < 10);
  return { rows, pages };
}

const NEW_RECORD = {
  name: "Teaching",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: 1000,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: null,
  notes: null,
};

describe("the tax records", () => {
  it("the household's two records come one a page, with the next cursor until the last", async () => {
    const api = await signedIn();
    const first = await api("/v1/tax-records");
    expect(first.headers.get("x-next-cursor")).toBe("1");
    expect(TaxRecordListResponse.parse(await first.json()).map((r) => r.name)).toEqual([
      "Design work",
    ]);
    const second = await api("/v1/tax-records?cursor=1");
    expect(second.headers.get("x-next-cursor")).toBeNull();
    expect(TaxRecordListResponse.parse(await second.json()).map((r) => r.name)).toEqual([
      "Workshops",
    ]);
    const { rows, pages } = await allRows(api);
    expect([rows.length, pages]).toEqual([2, 2]);
    // The ids are kept between reads, so an edit finds its row.
    expect((await allRows(api)).rows.map((r) => r.id)).toEqual(rows.map((r) => r.id));
  });

  it("a cursor it never gave is 400", async () => {
    const api = await signedIn();
    expect((await api("/v1/tax-records?cursor=nine")).status).toBe(400);
  });

  it("another household has none", async () => {
    server.setScenario({ data: "renter" });
    const api = await signedIn();
    const res = await api("/v1/tax-records");
    expect(TaxRecordListResponse.parse(await res.json())).toEqual([]);
    expect(res.headers.get("x-next-cursor")).toBeNull();
  });

  it("POST adds a record with the backend's defaults; a reset removes it", async () => {
    const api = await signedIn();
    const res = await api("/v1/tax-records", { method: "POST", body: NEW_RECORD });
    expect(res.status).toBe(200);
    const saved = parseBody(TaxRecordResponse, await res.json());
    expect([saved.name, saved.amount, saved.accountId, saved.hasReceipt]).toEqual([
      "Teaching",
      1000,
      null,
      false,
    ]);
    expect((await allRows(api)).rows.map((r) => r.name)).toEqual([
      "Design work",
      "Workshops",
      "Teaching",
    ]);
    expect(server.stats().taxWrites).toBe(1);
    await fetch(`${server.origin}/__fixture/reset`, { method: "POST" });
    server.setScenario({ data: "self-employed" });
    expect((await allRows(await signedIn())).rows).toHaveLength(2);
  });

  it("a body the backend refuses is 400 and saves nothing", async () => {
    const api = await signedIn();
    const res = await api("/v1/tax-records", {
      method: "POST",
      body: { ...NEW_RECORD, userId: "someone-else" },
    });
    expect(res.status).toBe(400);
    expect(parseBody(ErrorResponse, await res.json()).code).toBe("validation_failed");
    expect(server.stats().taxWrites).toBe(0);
  });

  it("PATCH with the current version saves and moves the version on; an old one is 412", async () => {
    const api = await signedIn();
    const [design] = (await allRows(api)).rows;
    if (!design) {
      throw new Error("no record");
    }
    const stale = await api(`/v1/tax-records/${design.id}`, {
      method: "PATCH",
      body: { amount: 1600 },
      ifMatch: etagFor("2020-01-01T00:00:00.000Z"),
    });
    expect(stale.status).toBe(412);
    expect(parseBody(ErrorResponse, await stale.json()).code).toBe("precondition_failed");
    const res = await api(`/v1/tax-records/${design.id}`, {
      method: "PATCH",
      body: { amount: 1600 },
      ifMatch: etagFor(design.updatedAt),
    });
    expect(res.status).toBe(200);
    const saved = parseBody(TaxRecordResponse, await res.json());
    expect([saved.amount, saved.updatedAt]).toEqual([1600, new Date(NOW + 1).toISOString()]);
    expect((await allRows(api)).rows[0]?.amount).toBe(1600);
    expect(server.stats().taxWrites).toBe(1);
  });

  it("DELETE removes the record; an unknown one is 404", async () => {
    const api = await signedIn();
    const [design] = (await allRows(api)).rows;
    if (!design) {
      throw new Error("no record");
    }
    const res = await api(`/v1/tax-records/${design.id}`, { method: "DELETE" });
    expect(parseBody(DeleteTaxRecordResponse, await res.json())).toEqual({ success: true });
    expect((await allRows(api)).rows.map((r) => r.name)).toEqual(["Workshops"]);
    const again = await api(`/v1/tax-records/${design.id}`, { method: "DELETE" });
    expect(again.status).toBe(404);
    expect(server.stats().taxWrites).toBe(1);
  });

  it("without a token it is 401, and the data being down is 503", async () => {
    expect((await fetch(`${server.origin}/v1/tax-records`)).status).toBe(401);
    const api = await signedIn();
    server.setScenario({ data: "unavailable" });
    expect((await api("/v1/tax-records")).status).toBe(503);
  });
});

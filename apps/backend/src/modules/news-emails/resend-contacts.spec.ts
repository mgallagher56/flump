import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../../testing/caught";
import { resendContactsConfig } from "./news-emails.config";
import { ResendContactsClient, ResendContactsError } from "./resend-contacts";

const apiKey = ["re", randomBytes(6).toString("hex")].join("_");
const segmentId = "5e4d5e4d-5e4d-4e4d-8e4d-5e4d5e4d5e4d";
const EMAIL = "sam+news@example.invalid";
const LIST = `/segments/${segmentId}/contacts`;

/** A client whose calls answer the given [status, body] pairs in turn. */
function clientAnswering(...answers: Array<[number, unknown?]>) {
  const fetchFn = vi.fn(async (_url: string, _init: RequestInit) => {
    const [status, body = {}] = answers.shift() ?? [];
    if (status === undefined) {
      throw new Error("unexpected call");
    }
    return new Response(JSON.stringify(body), { status });
  });
  return {
    client: new ResendContactsClient({ apiKey, segmentId }, fetchFn),
    fetchFn,
    calls: () =>
      fetchFn.mock.calls.map(([url, init]) =>
        [init.method, url.replace("https://api.resend.com", ""), init.body]
          .filter(Boolean)
          .join(" "),
      ),
  };
}

const person = (id: string) => ({ id, email: `${id}@example.invalid`, unsubscribed: false });
const emptyList: [number, unknown] = [200, { data: [], has_more: false }];

describe("resendContactsConfig", () => {
  it("needs both variables, trimmed and not blank", () => {
    expect(
      resendContactsConfig({
        RESEND_CONTACTS_API_KEY: ` ${apiKey} `,
        RESEND_NEWS_SEGMENT_ID: segmentId,
      }),
    ).toEqual({ apiKey, segmentId });
    expect(resendContactsConfig({ RESEND_CONTACTS_API_KEY: apiKey })).toBeNull();
    expect(
      resendContactsConfig({ RESEND_CONTACTS_API_KEY: " ", RESEND_NEWS_SEGMENT_ID: segmentId }),
    ).toBeNull();
  });
});

describe("ResendContactsClient", () => {
  it("creates a new address in the list's segment", async () => {
    const { client, calls, fetchFn } = clientAnswering([404], [201, { id: "c1" }]);
    await expect(client.subscribe(EMAIL)).resolves.toBe("c1");
    expect(calls()).toEqual([
      `PATCH /contacts/sam%2Bnews%40example.invalid {"unsubscribed":false}`,
      `POST /contacts {"email":"${EMAIL}","unsubscribed":false,"segments":[{"id":"${segmentId}"}]}`,
    ]);
    const headers = new Headers(fetchFn.mock.calls[1]?.[1].headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${apiKey}`);
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("puts an address Resend already has back on the list and in the segment", async () => {
    const { client, calls } = clientAnswering([200, { id: "c1" }], [200]);
    await expect(client.subscribe(EMAIL)).resolves.toBe("c1");
    expect(calls()[1]).toBe(`POST /contacts/c1/segments/${segmentId}`);
  });

  it("fails the join when the segment refuses it, so that it is tried again", async () => {
    const { client } = clientAnswering([200, { id: "c1" }], [500]);
    const error = await caught(client.subscribe(EMAIL), ResendContactsError);
    expect(error).toBeInstanceOf(ResendContactsError);
    expect(error).toMatchObject({ step: "add", status: 500 });
  });

  it("believes a 404 only once this key has read the list, and checks that once", async () => {
    const { client, calls } = clientAnswering([404], emptyList, [404], [404]);
    await client.remove("c1");
    await expect(client.unsubscribe("c2")).resolves.toBe(false);
    await expect(client.find("c3")).resolves.toBeNull();
    expect(calls()).toEqual([
      "DELETE /contacts/c1",
      `GET ${LIST}?limit=1`,
      `PATCH /contacts/c2 {"unsubscribed":true}`,
      "GET /contacts/c3",
    ]);
  });

  it("does not believe a 404 from a key that cannot read the list", async () => {
    const { client } = clientAnswering([404], [404]);
    await expect(client.remove("c1")).rejects.toMatchObject({ step: "list", status: 404 });
  });

  it("reads every page of the list", async () => {
    const { client, calls } = clientAnswering(
      [200, { data: [person("a"), person("b")], has_more: true }],
      [200, { data: [person("c")], has_more: false }],
    );
    expect((await client.list()).map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(calls()).toEqual([`GET ${LIST}?limit=100`, `GET ${LIST}?limit=100&after=b`]);
  });

  it("keeps the address, the key and Resend's words out of its errors", async () => {
    const { client } = clientAnswering([422, { message: `bad ${EMAIL}` }]);
    const refused = await caught(client.subscribe(EMAIL), ResendContactsError);
    expect(String(refused)).toBe("ResendContactsError: Resend contacts: add failed (422)");
    const { client: unreachable } = clientAnswering();
    expect(String(await caught(unreachable.find(EMAIL), ResendContactsError))).toBe(
      "ResendContactsError: Resend contacts: read failed",
    );
  });
});

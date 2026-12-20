import { describe, expect, it, vi } from "vite-plus/test";
import { InMemoryMailer, MailError } from "./mailer";
import type { MailMessage } from "./mailer";
import { RESEND_EMAILS_URL, ResendMailer } from "./resend.mailer";

const apiKey = ["re", "test", "key", String(Date.now())].join("_");
const message: MailMessage = {
  to: "person@example.invalid",
  subject: "Changes to Flump's terms",
  text: "Plain words.",
  html: "<p>Plain words.</p>",
  idempotencyKey: "legal-notice/terms/0.2/abc",
};

const respond = (status: number, body: unknown = {}) =>
  vi.fn<(input: string, init: RequestInit) => Promise<Response>>(
    async () => new Response(JSON.stringify(body), { status }),
  );

/** The send's rejection, which must be a MailError. */
async function mailErrorOf(sending: Promise<unknown>): Promise<MailError> {
  const error = await sending.then(
    () => null,
    (error_: unknown) => error_,
  );
  if (!(error instanceof MailError)) {
    throw new Error("expected a MailError");
  }
  return error;
}

describe("ResendMailer", () => {
  it("posts one message to Resend with the key, the Idempotency-Key and both bodies", async () => {
    const fetchFn = respond(200, { id: "msg_123" });
    const mailer = new ResendMailer({ apiKey, from: "Flump <hello@flump.io>" }, fetchFn);

    await expect(mailer.send(message)).resolves.toEqual({ id: "msg_123" });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? ["", {}];
    expect(url).toBe(RESEND_EMAILS_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": "legal-notice/terms/0.2/abc",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      from: "Flump <hello@flump.io>",
      to: ["person@example.invalid"],
      subject: "Changes to Flump's terms",
      text: "Plain words.",
      html: "<p>Plain words.</p>",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    [429, "rate_limited"],
    [500, "unavailable"],
    [503, "unavailable"],
    [409, "unavailable"],
    [422, "rejected"],
    [403, "rejected"],
    [401, "rejected"],
  ] as const)("maps HTTP %i to %s, with no address or key in the error", async (status, kind) => {
    const mailer = new ResendMailer(
      { apiKey, from: "hello@flump.io" },
      respond(status, { message: "person@example.invalid is bad" }),
    );
    const error = await mailErrorOf(mailer.send(message));
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
    expect(error.message).not.toContain("example.invalid");
    expect(error.message).not.toContain(apiKey);
  });

  it.each([
    [422, { name: "validation_error", message: "Invalid `to` field." }, "recipient_rejected"],
    [400, { name: "validation_error", message: "Invalid `to` field." }, "recipient_rejected"],
    // Not about the address: the sender, another field, the key or the domain.
    [422, { name: "invalid_from_address", message: "Invalid `from` field." }, "rejected"],
    [422, { name: "validation_error", message: "Invalid `from` field." }, "rejected"],
    [403, { name: "validation_error", message: "Invalid `to` field." }, "rejected"],
    [
      403,
      { name: "validation_error", message: "The flump.io domain is not verified." },
      "rejected",
    ],
    [401, { name: "missing_api_key", message: "Missing API key" }, "rejected"],
    [422, "not json", "rejected"],
  ] as const)("maps HTTP %i %j to %s", async (status, body, kind) => {
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, respond(status, body));
    const error = await mailErrorOf(mailer.send(message));
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
  });

  it("treats a network failure or timeout as unavailable", async () => {
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, async () => {
      throw new Error(`connect failed for ${apiKey}`);
    });
    expect(await mailErrorOf(mailer.send(message))).toEqual(new MailError("unavailable"));
  });

  it("answers an empty id when Resend's body has none", async () => {
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, respond(200, {}));
    await expect(mailer.send(message)).resolves.toEqual({ id: "" });
  });

  it("passes the message's own headers in Resend's headers field", async () => {
    const fetchFn = respond(200, { id: "msg_h" });
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, fetchFn);
    const headers = {
      "List-Unsubscribe": "<https://app.example.invalid/email/unsubscribe?token=abc>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };

    await mailer.send({ ...message, headers });

    const [, init] = fetchFn.mock.calls[0] ?? ["", {}];
    expect(JSON.parse(String(init.body)).headers).toEqual(headers);
  });

  it("sends no headers field when the message has none", async () => {
    const fetchFn = respond(200, { id: "msg_n" });
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, fetchFn);

    await mailer.send({ ...message, headers: {} });

    const [, init] = fetchFn.mock.calls[0] ?? ["", {}];
    expect(Object.keys(JSON.parse(String(init.body)))).not.toContain("headers");
  });

  it.each([
    ["a CR in a value", { "List-Unsubscribe": "<https://x.invalid>\rBcc: a@b.invalid" }],
    ["an LF in a value", { "List-Unsubscribe": "<https://x.invalid>\nBcc: a@b.invalid" }],
    ["a CRLF in a name", { "X-Flump\r\nBcc": "a@b.invalid" }],
    ["an empty name", { " ": "value" }],
  ])("refuses %s as rejected and sends nothing", async (_case, headers) => {
    const fetchFn = respond(200, { id: "never" });
    const mailer = new ResendMailer({ apiKey, from: "hello@flump.io" }, fetchFn);

    expect(await mailErrorOf(mailer.send({ ...message, headers }))).toEqual(
      new MailError("rejected"),
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("InMemoryMailer", () => {
  it("keeps each message once per idempotency key, as Resend does", async () => {
    const mailer = new InMemoryMailer();
    const first = await mailer.send(message);
    const again = await mailer.send({ ...message, subject: "Again" });
    const other = await mailer.send({ ...message, idempotencyKey: "other" });
    expect(again).toEqual(first);
    expect(other.id).not.toBe(first.id);
    expect(mailer.sent.map((m) => m.idempotencyKey)).toEqual([message.idempotencyKey, "other"]);
  });

  it("throws the set failure", async () => {
    const mailer = new InMemoryMailer();
    mailer.failWith = new MailError("rejected", 422);
    await expect(mailer.send(message)).rejects.toEqual(new MailError("rejected", 422));
    expect(mailer.sent).toEqual([]);
  });

  it("refuses a header with a line break, as Resend's mailer does", async () => {
    const mailer = new InMemoryMailer();
    await expect(
      mailer.send({ ...message, headers: { "List-Unsubscribe": "<a>\r\nBcc: x" } }),
    ).rejects.toEqual(new MailError("rejected"));
    expect(mailer.sent).toEqual([]);
  });
});

/**
 * @jest-environment node
 */
/**
 * The fixture server's `POST /v1/feedback` (Send feedback, 12 Dec 2026): what `feedback.yaml`
 * sends. The strict body, 201 with the note's id, `Idempotency-Key` replays and refusals as the
 * backend's interceptor, the sign-in and invitation checks, and the count a flow reads.
 */
import { createHash, randomBytes } from "node:crypto";
import { CreateFeedbackResponse, ErrorResponse } from "@flump/api-contract";
import { parseBody, stringField } from "./parse-body";
import type { FixtureServer } from "./server";
import { startFixtureServer } from "./server";
import { newSigningKey } from "./tokens";

const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_feedback";
const REDIRECT = "flump://auth/callback";

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({
    port: 0,
    clientId: CLIENT_ID,
    now: () => Date.UTC(2026, 11, 12, 12, 0, 0),
    signingKey,
  });
});

afterEach(async () => {
  await server.close();
});

interface Init {
  body?: unknown;
  idempotencyKey?: string;
  token?: string | null;
}

/** Signs in through the stand-in; returns a POST /v1/feedback with the access token. */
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
  const accessToken = stringField(await tokens.json(), "access_token");
  return (init: Init = {}) => {
    const token = init.token === undefined ? accessToken : init.token;
    return fetch(`${server.origin}/v1/feedback`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token !== null && { authorization: `Bearer ${token}` }),
        ...(init.idempotencyKey && { "idempotency-key": init.idempotencyKey }),
      },
      body: JSON.stringify(init.body ?? NOTE),
    });
  };
}

/** What the phone sends from More (`SendFeedback`). */
const NOTE = {
  kind: "idea",
  message: "The check-in could remember where I stopped.",
  source: "mobile.more",
  appVersion: "1.4.0",
  platform: "android",
};

const errorCode = async (res: Response) => ErrorResponse.parse(await res.json()).code;

describe("POST /v1/feedback", () => {
  it("stores a note: 201 with its id, counted once", async () => {
    const send = await signedIn();
    const res = await send({ idempotencyKey: "feedback:key-1" });
    expect(res.status).toBe(201);
    const { id } = parseBody(CreateFeedbackResponse, await res.json());
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(server.stats().feedbackSent).toBe(1);
  });

  it("the same key and words replay the first answer and store nothing more", async () => {
    const send = await signedIn();
    const first = parseBody(
      CreateFeedbackResponse,
      await (await send({ idempotencyKey: "feedback:key-1" })).json(),
    );
    const again = await send({ idempotencyKey: "feedback:key-1" });
    expect(again.status).toBe(201);
    expect(parseBody(CreateFeedbackResponse, await again.json()).id).toBe(first.id);
    expect(server.stats().feedbackSent).toBe(1);
  });

  it("the same key with other words is 422 idempotency_key_reused; a new key is a new note", async () => {
    const send = await signedIn();
    await send({ idempotencyKey: "feedback:key-1" });
    const changed = { ...NOTE, message: "Something else." };
    const reused = await send({ idempotencyKey: "feedback:key-1", body: changed });
    expect(reused.status).toBe(422);
    expect(await errorCode(reused)).toBe("idempotency_key_reused");
    const fresh = await send({ idempotencyKey: "feedback:key-2", body: changed });
    expect(fresh.status).toBe(201);
    expect(server.stats().feedbackSent).toBe(2);
  });

  it("refuses a key that is not 1 to 255 printable ASCII characters, as the backend: 400, nothing stored", async () => {
    const send = await signedIn();
    for (const idempotencyKey of ["k".repeat(256), "feedback:\tkey", "feedback:café"]) {
      const res = await send({ idempotencyKey });
      expect(res.status).toBe(400);
      const error = ErrorResponse.parse(await res.json());
      expect(error.code).toBe("validation_failed");
      expect(error.issues?.[0]?.path).toBe("headers.idempotency-key");
    }
    expect(server.stats().feedbackSent).toBe(0);
    // The longest a key may be is taken.
    expect((await send({ idempotencyKey: "k".repeat(255) })).status).toBe(201);
    expect(server.stats().feedbackSent).toBe(1);
  });

  it("refuses a body the contract refuses, as the backend: 400 validation_failed, nothing stored", async () => {
    const send = await signedIn();
    for (const body of [
      { ...NOTE, message: "   " },
      { ...NOTE, kind: "praise" },
      { ...NOTE, extra: true },
    ]) {
      const res = await send({ body });
      expect(res.status).toBe(400);
      expect(await errorCode(res)).toBe("validation_failed");
    }
    expect(server.stats().feedbackSent).toBe(0);
  });

  it("needs a signed-in person who has agreed to the terms: 401 without a token, 403 by scenario", async () => {
    const send = await signedIn();
    const anonymous = await send({ token: null });
    expect(anonymous.status).toBe(401);
    server.setScenario({ terms: "required" });
    const refused = await send();
    expect(refused.status).toBe(403);
    expect(await errorCode(refused)).toBe("terms_not_accepted");
    expect(server.stats().feedbackSent).toBe(0);
  });

  it("a reset forgets the keys and the count", async () => {
    const send = await signedIn();
    await send({ idempotencyKey: "feedback:key-1" });
    await fetch(`${server.origin}/__fixture/reset`, { method: "POST" });
    expect(server.stats().feedbackSent).toBe(0);
    const resend = await signedIn();
    const changed = { ...NOTE, message: "After the reset." };
    const res = await resend({ idempotencyKey: "feedback:key-1", body: changed });
    expect(res.status).toBe(201);
    expect(server.stats().feedbackSent).toBe(1);
  });
});

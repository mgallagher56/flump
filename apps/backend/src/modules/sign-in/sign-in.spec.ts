import "reflect-metadata";
import { CheckSignInCodeResponse, SignInModeResponse } from "@flump/api-contract";
import type { INestApplication } from "@nestjs/common";
import { Logger } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BetaInvitesService } from "../../beta/beta-invites.service";
import { newInviteToken } from "../../beta/invite-token";
import { registerReporter } from "../../observability/report";
import { MemorySharedRateLimitStore } from "../../security/rate-limit.store";
import { SHARED_RATE_LIMIT_STORE } from "../../security/shared-rate-limit";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_SIG_HEADER,
  signClientIp,
} from "../../security/signed-client-ip";
import { SignInCodesStore } from "./sign-in-codes.store";
import type { SignInCodeRecord } from "./sign-in-codes.store";
import {
  codeDigest,
  DEVICE_MS,
  newTicketId,
  openDevice,
  openTicket,
  sealDevice,
  sealTicket,
  TICKET_MS,
} from "./sign-in-seals";
import { SignInController } from "./sign-in.controller";
import { REPLY_MS, SignInAlert, SignInService } from "./sign-in.service";

const KEY = ["workos", "test", "key"].join("-");
const WEB_KEY = "w".repeat(40);
const MEMBER = "member@test.example.com";
const STRANGER = "nobody@test.example.com";
const GOOD_INVITE = newInviteToken();

/** The parts of a request to either that the stand-ins below read. */
interface Asked {
  email?: string;
  code?: string;
}

/** What WorkOS and Cloudflare were asked, and how they answer. */
interface World {
  accounts: Set<string>;
  asked: Array<{ path: string; body: Asked }>;
  codes: Map<string, string>;
  human: { success: boolean; action?: string; hostname?: string } | "down";
  fault: { path: string; status: number; body: unknown } | null;
  /** WorkOS Radar's name for a code request. */
  attempt?: string;
}

let world: World;
let app: INestApplication;
let store: MemorySharedRateLimitStore;
/** `sign_in_codes`, as sign-in-codes.store.integration.spec.ts proves the real one works. */
let codes: Map<string, SignInCodeRecord>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const user = (email: string) => ({
  object: "user",
  id: `user_${email}`,
  email,
  email_verified: true,
  first_name: null,
  last_name: null,
  profile_picture_url: null,
  last_sign_in_at: null,
  created_at: "2026-12-23T00:00:00.000Z",
  updated_at: "2026-12-23T00:00:00.000Z",
  external_id: null,
  metadata: { private: "note" },
});

async function outside(input: unknown, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const text = typeof init?.body === "string" ? init.body : "{}";
  const body: Asked = JSON.parse(text);
  if (url.hostname === "challenges.cloudflare.com") {
    world.asked.push({ path: "human", body });
    if (world.human === "down") {
      throw new Error("down");
    }
    return json(200, world.human);
  }
  const path = url.pathname.replace("/user_management/", "");
  world.asked.push({ path, body });
  if (world.fault?.path === path) {
    return json(world.fault.status, world.fault.body);
  }
  if (path === "users" && (init?.method ?? "GET") === "GET") {
    const email = url.searchParams.get("email") ?? "";
    const data = world.accounts.has(email) ? [user(email)] : [];
    return json(200, { object: "list", data, list_metadata: {} });
  }
  const email = body.email ?? "";
  if (path === "users") {
    world.accounts.add(email);
    return json(201, user(email));
  }
  if (path === "magic_auth") {
    const code = String(100_000 + world.asked.length);
    world.codes.set(email, code);
    return json(201, {
      id: "magic",
      user_id: `user_${email}`,
      email,
      code,
      radar_auth_attempt_id: world.attempt,
    });
  }
  return body.code === world.codes.get(email)
    ? json(200, { user: user(email), access_token: "access", refresh_token: "refresh" })
    : json(400, { code: "invalid_one_time_code" });
}

const post = (path: string, body: object, ip = "203.0.113.1") =>
  request(app.getHttpServer())
    .post(`/sign-in/${path}`)
    .set(CLIENT_IP_HEADER, ip)
    .set(CLIENT_IP_SIG_HEADER, signClientIp(WEB_KEY, ip))
    .send(body);
const send = (email: string, extra: object = {}, ip?: string) =>
  post("code", { email, humanCheck: "passed", ...extra }, ip);
const unsigned = () => request(app.getHttpServer()).post("/sign-in/code");
/** A ticket and the code noted under it, as if WorkOS had emailed it. */
function ticketFor(email: string, code: string, known = false): string {
  const ticketId = newTicketId();
  codes.set(ticketId, { ticketId, digest: codeDigest(KEY, ticketId, code), attempt: null });
  return sealTicket(KEY, { id: ticketId, email, known });
}
const mode = async () =>
  SignInModeResponse.parse((await request(app.getHttpServer()).get("/sign-in")).body);
/** Of 25 wrong codes for one address, each on its own ticket and from its own place. */
async function refusedGuesses(known: boolean): Promise<number> {
  let refused = 0;
  for (let i = 0; i < 25; i++) {
    const ticket = ticketFor(MEMBER, "123456", known);
    const { status } = await post("session", { ticket, code: "654321" }, `198.51.100.${i}`);
    refused += status === 429 ? 1 : 0;
  }
  return refused;
}
const nothing = () => {};
const paths = () => world.asked.map((call) => call.path);
const wrong = (code: string | undefined) => (code === "000000" ? "111111" : "000000");

beforeEach(async () => {
  world = {
    accounts: new Set([MEMBER]),
    asked: [],
    codes: new Map(),
    human: { success: true, action: "sign-in", hostname: "app.flump.test" },
    fault: null,
  };
  codes = new Map();
  vi.stubEnv("OWN_SIGN_IN", "true");
  vi.stubEnv("RAILWAY_ENVIRONMENT", "");
  vi.stubEnv("WORKOS_API_KEY", KEY);
  vi.stubEnv("WORKOS_CLIENT_ID", "client_test");
  vi.stubEnv("TURNSTILE_SECRET_KEY", ["real", "secret"].join("-"));
  vi.stubEnv("WEB_ORIGIN", "https://app.flump.test");
  vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", WEB_KEY);
  vi.stubEnv("BETA_OPEN", "");
  vi.stubEnv("BETA_ADMIN_USER_IDS", "user_admin");
  vi.stubGlobal("fetch", vi.fn(outside));
  // WorkOS's library waits no time before trying again, and a reply is due after 20 ms, not 1 s.
  const wait = globalThis.setTimeout;
  vi.stubGlobal("setTimeout", (run: () => void, ms?: number) => {
    if (ms === REPLY_MS) {
      return wait(run, 20);
    }
    if (ms !== undefined && ms < 5000) {
      queueMicrotask(run);
    }
    return 0;
  });
  vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  store = new MemorySharedRateLimitStore();
  const module = await Test.createTestingModule({
    controllers: [SignInController],
    providers: [
      SignInService,
      {
        provide: SignInCodesStore,
        useValue: {
          save: async (record: SignInCodeRecord) => void codes.set(record.ticketId, record),
          use: async (ticketId: string) => codes.delete(ticketId),
          find: async (ticketId: string) => codes.get(ticketId) ?? null,
        },
      },
      { provide: SHARED_RATE_LIMIT_STORE, useValue: store },
      {
        provide: BetaInvitesService,
        useValue: { isUsable: async (token: string) => [GOOD_INVITE].includes(token) },
      },
    ],
  }).compile();
  app = module.createNestApplication();
  await app.init();
});

afterEach(async () => {
  await app.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the WorkOS key", () => {
  it("goes to WorkOS alone, whatever host the settings name", async () => {
    vi.stubEnv("WORKOS_API_HOSTNAME", "evil.test");
    vi.stubEnv("WORKOS_API_HTTPS", "false");
    vi.stubEnv("WORKOS_API_PORT", "8080");
    await send(MEMBER);
    const hosts = vi
      .mocked(globalThis.fetch)
      .mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : input).origin);
    expect(new Set(hosts)).toEqual(
      new Set(["https://challenges.cloudflare.com", "https://api.workos.com"]),
    );
  });
});

describe("the switch", () => {
  it("says whether it is on and where the human check is", async () => {
    expect(await mode()).toEqual({
      on: true,
      checkUrl: "https://app.flump.test/sign-in/check",
      isOpen: false,
    });
  });

  it("is off unless asked for, and then both calls are unknown", async () => {
    vi.stubEnv("OWN_SIGN_IN", "");
    expect(await mode()).toEqual({ on: false, checkUrl: null, isOpen: false });
    expect((await send(MEMBER)).status).toBe(404);
    expect((await post("session", { ticket: "x", code: "123456" })).status).toBe(404);
    expect((await post("session", { nonsense: true })).status).toBe(404);
    expect(world.asked).toEqual([]);
  });
});

describe("bots", () => {
  it.each([
    ["fails the check", { success: false }],
    ["passed it on another form", { success: true, action: "contact", hostname: "app.flump.test" }],
    ["passed it on another site", { success: true, action: "sign-in", hostname: "evil.test" }],
    ["shows no action", { success: true }],
  ])("sends nothing to someone who %s", async (_name, human) => {
    world.human = human;
    const { status, body } = await send(MEMBER);
    expect([status, body.code]).toEqual([400, "human_check"]);
    expect(paths()).toEqual(["human"]);
  });

  it("sends nothing when the check cannot be made", async () => {
    world.human = "down";
    expect((await send(MEMBER)).status).toBe(503);
    expect(paths()).toEqual(["human"]);
  });

  it("does not take Cloudflare's always-pass test key in production", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", `1x${"0".repeat(31)}AA`);
    world.human = { success: true };
    expect((await send(MEMBER)).status).toBe(200);
    vi.stubEnv("NODE_ENV", "production");
    expect((await send(MEMBER)).status).toBe(503);
  });

  it("cannot be left out", async () => {
    expect((await post("code", { email: MEMBER })).status).toBe(400);
  });
});

describe("limits", () => {
  it("stops many codes to one address, from however many places", async () => {
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      statuses.push(
        (await send(i === 2 ? MEMBER.toUpperCase() : MEMBER, {}, `198.51.100.${i}`)).status,
      );
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("refuses a web address signed with another key, and lets a phone's plain request in", async () => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(nothing);
    const body = { email: MEMBER, humanCheck: "passed" };
    const ip = "203.0.113.1";
    const other = await unsigned()
      .set(CLIENT_IP_HEADER, ip)
      .set(CLIENT_IP_SIG_HEADER, signClientIp("x".repeat(32), ip))
      .send(body);
    expect(other.status).toBe(503);
    expect(paths()).toEqual([]);
    expect((await unsigned().send(body)).status).toBe(200);
  });

  it("says a refused WorkOS key is Flump's fault, not the code's", async () => {
    const { ticket } = (await send(MEMBER)).body;
    world.fault = { path: "authenticate", status: 401, body: {} };
    const { body } = await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(body.code).toBe("unavailable");
  });

  it.each([500, 429, 401])(
    "does not count a right code as a wrong try on WorkOS's %i",
    async (status) => {
      world.fault = { path: "authenticate", status, body: {} };
      for (let i = 0; i < 12; i++) {
        const ticket = ticketFor(MEMBER, "123456");
        await post("session", { ticket, code: "123456" }, `198.51.100.${i}`);
      }
      // Once each: WorkOS's library must not send a spent code again.
      expect(paths().filter((path) => path === "authenticate")).toHaveLength(12);
      world.fault = null;
      world.codes.set(MEMBER, "123456");
      const ticket = ticketFor(MEMBER, "123456");
      expect((await post("session", { ticket, code: "123456" })).status).toBe(200);
    },
  );

  it("counts me+tag@ as the same inbox as me@", async () => {
    const statuses = [];
    for (const tag of ["", "+a", "+b"]) {
      statuses.push((await send(MEMBER.replace("@", `${tag}@`))).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it.each([
    [
      "dots and googlemail.com on Gmail",
      ["a.b@gmail.com", "ab@gmail.com", "a.b+x@googlemail.com"],
      429,
    ],
    [
      "dots elsewhere as another inbox",
      ["a.b@test.example.com", "ab@test.example.com", "a.b+x@test.example.com"],
      200,
    ],
  ])("counts %s", async (_name, spellings, last) => {
    world.accounts = new Set(spellings);
    const statuses = [];
    for (const email of spellings) {
      statuses.push((await send(email)).status);
    }
    expect(statuses).toEqual([200, 200, last]);
    // Each code still goes to the address as typed.
    expect([...world.codes.keys()]).toEqual(spellings.slice(0, last === 200 ? 3 : 2));
  });

  it("stops many codes from one place, counting a whole IPv6 /64 as one", async () => {
    let status = 0;
    for (let i = 0; i < 21; i++) {
      ({ status } = await send(`p${i}@test.example.com`, {}, `2001:db8:1:2::${i + 1}`));
    }
    expect(status).toBe(429);
  });

  it("gives five tries at a code, even all at once, then refuses the right one", async () => {
    const { ticket } = (await send(MEMBER)).body;
    const code = world.codes.get(MEMBER);
    const tries = await Promise.all(
      Array.from({ length: 8 }, () => post("session", { ticket, code: wrong(code) })),
    );
    expect(tries.filter((t) => t.status === 400)).toHaveLength(5);
    expect((await post("session", { ticket, code })).status).toBe(429);
    expect(paths()).not.toContain("authenticate");
  });

  it("does not let a stranger's wrong codes or requests lock out someone's own browser", async () => {
    const first = (await send(MEMBER, {}, "198.51.100.1")).body.ticket;
    const signedIn = await post("session", { ticket: first, code: world.codes.get(MEMBER) });
    const { device } = signedIn.body;
    let stopped = 0;
    for (let i = 0; i < 6; i++) {
      const sent = await send(MEMBER, {}, `203.0.113.${i + 10}`);
      stopped += sent.status === 429 ? 1 : 0;
      for (let guess = 0; sent.body.ticket && guess < 6; guess++) {
        await post("session", { ticket: sent.body.ticket, code: "000000" }, "203.0.113.9");
      }
    }
    expect(stopped).toBe(5);
    const { status, body } = await send(MEMBER, { device });
    expect(status).toBe(200);
    const again = await post("session", { ticket: body.ticket, code: world.codes.get(MEMBER) });
    expect(again.status).toBe(200);
  });

  it("bounds guesses at one address over a day, whatever the ticket or place", async () => {
    expect(await refusedGuesses(false)).toBe(15);
    // Apart from the strangers' count, and a limit all the same: passes can be collected.
    expect(await refusedGuesses(true)).toBe(5);
  });

  it("limits a known browser too, and knows it only for its own address", async () => {
    const device = sealDevice(KEY, MEMBER);
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await send(MEMBER, { device })).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
    const now = Date.now();
    expect(openDevice(KEY, device, STRANGER, now)).toBeNull();
    expect(openDevice(KEY, device, MEMBER, now + DEVICE_MS + 1000)).toBeNull();
    expect(openDevice(KEY, ticketFor(MEMBER, "123456"), MEMBER, now)).toBeNull();
  });

  it("limits codes to one address over a day, however many known browsers ask", async () => {
    let sent = 0;
    for (let i = 0; i < 32; i++) {
      const { status } = await send(MEMBER, { device: sealDevice(KEY, MEMBER) }, `198.51.100.${i}`);
      sent += status === 200 ? 1 : 0;
    }
    expect(sent).toBe(30);
  });

  it("still signs someone in when their try cannot be given back", async () => {
    const { ticket } = (await send(MEMBER)).body;
    vi.spyOn(store, "refund").mockRejectedValue(new Error("db down"));
    const { status } = await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(status).toBe(200);
  });

  it("refuses everything when the counters cannot be read", async () => {
    vi.spyOn(store, "hit").mockRejectedValue(new Error("db down"));
    expect((await send(MEMBER)).status).toBe(503);
    const ticket = ticketFor(MEMBER, "123456");
    expect((await post("session", { ticket, code: "123456" })).status).toBe(503);
    expect(world.asked).toEqual([]);
  });

  it("reports once an hour when there are unusually many, and still lets people in", async () => {
    const capture = vi.fn();
    registerReporter({ capture, close: async () => true });
    const all = store.hit.bind(store);
    vi.spyOn(store, "hit").mockImplementation(async (key, windows, now) =>
      key.startsWith("sign-in:all:")
        ? { allowed: false, retryAfterSeconds: 1 }
        : all(key, windows, now),
    );
    const { ticket } = (await send(MEMBER)).body;
    const { status } = await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(status).toBe(200);
    await send("other@test.example.com");
    registerReporter(undefined);
    expect(capture.mock.calls.map(([error]) => String(error))).toEqual([
      "SignInAlert: Unusually many sign-in codes asked for in the last hour",
      "SignInAlert: Unusually many sign-in codes checked in the last hour",
    ]);
    expect(capture.mock.calls[0]?.[0]).toBeInstanceOf(SignInAlert);
  });

  it("does not count a used-up ticket towards the total over everyone", async () => {
    const { ticket } = (await send(MEMBER)).body;
    const hit = vi.spyOn(store, "hit");
    for (let i = 0; i < 9; i++) {
      await post("session", { ticket, code: "000000" });
    }
    expect(hit.mock.calls.filter(([key]) => key === "sign-in:all:check")).toHaveLength(5);
  });
});

describe("a code works only where it was asked for", () => {
  it("signs in with its own ticket", async () => {
    const { ticket } = (await send(MEMBER)).body;
    const { status, body } = await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(status).toBe(200);
    expect(CheckSignInCodeResponse.parse(body)).toMatchObject({
      accessToken: "access",
      refreshToken: "refresh",
      user: { id: `user_${MEMBER}`, email: MEMBER },
    });
  });

  it("takes a right code once, even sent many times at once", async () => {
    const { ticket } = (await send(MEMBER)).body;
    const code = world.codes.get(MEMBER);
    const tries = await Promise.all(
      Array.from({ length: 4 }, () => post("session", { ticket, code })),
    );
    expect(tries.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(paths().filter((path) => path === "authenticate")).toHaveLength(1);
  });

  it("refuses the right code with another ticket for the same address, unseen by WorkOS", async () => {
    const theirs = (await send(MEMBER)).body.ticket;
    await send(MEMBER);
    const answer = await post("session", { ticket: theirs, code: world.codes.get(MEMBER) });
    expect([answer.status, answer.body.code]).toEqual([400, "code_refused"]);
    expect(paths()).not.toContain("authenticate");
  });

  it("refuses a changed, foreign or expired ticket", () => {
    const now = Date.now();
    const kept = { id: newTicketId(), email: MEMBER, known: false };
    const ticket = sealTicket(KEY, kept, now);
    expect(openTicket(KEY, ticket, now + TICKET_MS - 1)).toEqual(kept);
    expect(openTicket(KEY, ticket, now + TICKET_MS)).toBeNull();
    expect(openTicket("another key", ticket, now)).toBeNull();
    const at = 40;
    const changed = ticket.slice(0, at) + (ticket[at] === "A" ? "B" : "A") + ticket.slice(at + 1);
    expect(openTicket(KEY, changed, now)).toBeNull();
    expect(openTicket(KEY, "", now)).toBeNull();
  });

  it("keeps no code or address in the table", async () => {
    await send(MEMBER);
    const rows = JSON.stringify([...codes.values()]);
    expect(codes.size).toBe(1);
    expect(rows).not.toContain(world.codes.get(MEMBER));
    expect(rows).not.toContain(MEMBER);
  });
});

describe("strangers", () => {
  it("makes no account and sends no email for someone with no account and no invite", async () => {
    expect((await send(STRANGER)).status).toBe(200);
    expect((await send(STRANGER, { invite: newInviteToken() })).status).toBe(200);
    expect(paths().filter((path) => path !== "human")).toEqual(["users", "users"]);
    expect(world.accounts).toEqual(new Set([MEMBER]));
  });

  it("lets someone in with a usable invite, a few addresses at most", async () => {
    const { ticket } = (await send(STRANGER, { invite: GOOD_INVITE })).body;
    const signedIn = await post("session", { ticket, code: world.codes.get(STRANGER) });
    expect(signedIn.status).toBe(200);
    for (let i = 0; i < 6; i++) {
      await send(`more${i}@test.example.com`, { invite: GOOD_INVITE });
    }
    // The member, the one above and one more: two on the one invite.
    expect(world.accounts.size).toBe(3);
  });

  it("does not show an invite's holder who has an account, by what is left of the invite", async () => {
    await send(MEMBER, { invite: GOOD_INVITE });
    await send(MEMBER, { invite: GOOD_INVITE }, "198.51.100.2");
    await send("first@test.example.com", { invite: GOOD_INVITE });
    await send("second@test.example.com", { invite: GOOD_INVITE });
    // As it would be had the first address been a stranger's: two addresses, then no more.
    expect([...world.accounts]).toEqual([MEMBER, "first@test.example.com"]);
  });

  it("does not show an invite's holder who is on the allow list either", async () => {
    vi.stubEnv("BETA_ALLOWED_EMAILS", STRANGER);
    for (const email of [STRANGER, "first@test.example.com", "second@test.example.com"]) {
      await send(email, { invite: GOOD_INVITE });
    }
    expect([...world.accounts]).toEqual([MEMBER, STRANGER, "first@test.example.com"]);
  });

  it("lets in an address on the allow list, and anyone once the beta is open", async () => {
    vi.stubEnv("BETA_ALLOWED_EMAILS", STRANGER);
    await send(STRANGER);
    expect(world.codes.has(STRANGER)).toBe(true);
    vi.stubEnv("BETA_ALLOWED_EMAILS", "");
    vi.stubEnv("BETA_OPEN", "true");
    await send("open@test.example.com");
    expect(world.codes.has("open@test.example.com")).toBe(true);
  });
});

describe("who has an account", () => {
  const sameLength = STRANGER.padStart(MEMBER.length, "x").slice(-MEMBER.length);

  it("answers alike with and without an account, for a code sent and a wrong guess", async () => {
    const seen = [];
    for (const email of [MEMBER, sameLength]) {
      const sent = await send(email);
      const guess = await post("session", { ticket: sent.body.ticket, code: "000000" });
      seen.push([
        sent.status,
        Object.keys(sent.body),
        sent.body.ticket.length,
        guess.status,
        guess.body,
      ]);
    }
    expect(seen[0]).toEqual(seen[1]);
  });

  it.each([
    [403, { code: "policy_denied" }],
    [429, { code: "rate_limited" }],
  ])("does not say so when WorkOS will not send to an account (%s)", async (status, body) => {
    world.fault = { path: "magic_auth", status, body };
    expect((await send(MEMBER)).status).toBe(200);
  });

  it("does say when WorkOS is down for everyone", async () => {
    world.fault = { path: "users", status: 400, body: { code: "broken" } };
    expect((await send(MEMBER)).status).toBe(503);
    expect((await send(STRANGER)).status).toBe(503);
  });

  it.each(["users", "magic_auth"])(
    "replies when due although WorkOS is slow at %s, and the late code still works",
    async (slow) => {
      let answer = nothing;
      vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
        if (new URL(String(input)).pathname.endsWith(slow)) {
          await new Promise<void>((resolve) => {
            answer = resolve;
          });
        }
        return outside(input, init);
      });
      const sent = await send(MEMBER);
      expect(sent.status).toBe(200);
      expect(codes.size).toBe(0);
      answer();
      await vi.waitFor(() => expect(codes.size).toBe(1), { interval: 0 });
      const { ticket } = sent.body;
      const { status } = await post("session", { ticket, code: world.codes.get(MEMBER) });
      expect(status).toBe(200);
    },
  );

  it("does not reply early when WorkOS is quick", async () => {
    let due = nothing;
    vi.stubGlobal("setTimeout", (run: () => void, ms?: number) => {
      if (ms === REPLY_MS) {
        due = run;
      }
      return 0;
    });
    let replied = false;
    const reply = app
      .get(SignInService)
      .sendCode({ email: MEMBER, humanCheck: "passed", caller: { ip: "198.51.100.7" } })
      .then(() => {
        replied = true;
      });
    await vi.waitFor(() => expect(codes.size).toBe(1), { interval: 0 });
    expect(replied).toBe(false);
    due();
    await reply;
  });

  it.each(["", "true"])("hides a failure after the lookup (BETA_OPEN=%s)", async (open) => {
    vi.stubEnv("BETA_OPEN", open);
    vi.stubEnv("BETA_ALLOWED_EMAILS", STRANGER);
    for (const path of ["users", "magic_auth"]) {
      vi.mocked(globalThis.fetch).mockImplementation((input, init) =>
        String(input).endsWith(path) && init?.method === "POST"
          ? Promise.resolve(json(422, { code: "broken" }))
          : outside(input, init),
      );
      expect((await send(STRANGER, {}, "198.51.100.8")).status).toBe(200);
      expect((await send(path === "users" ? MEMBER : "second@test.example.com")).status).toBe(200);
      vi.stubEnv("BETA_ALLOWED_EMAILS", "second@test.example.com");
    }
  });

  it("tells WorkOS Radar its own name for the attempt", async () => {
    world.attempt = "radar_attempt_1";
    const { ticket } = (await send(MEMBER)).body;
    await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(JSON.stringify(world.asked.at(-1)?.body)).toContain("radar_attempt_1");
  });

  it("points someone who must sign in another way to the other page", async () => {
    const { ticket } = (await send(MEMBER)).body;
    world.fault = { path: "authenticate", status: 403, body: { code: "mfa_challenge" } };
    const { body } = await post("session", { ticket, code: world.codes.get(MEMBER) });
    expect(body.code).toBe("other_page");
  });
});

it("never answers with the emailed code, and refuses extra fields", async () => {
  const { text } = await send(MEMBER);
  expect(text).not.toContain(world.codes.get(MEMBER));
  expect((await send(MEMBER, { client_secret: "x" })).status).toBe(400);
});

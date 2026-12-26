import { ConfigService } from "@nestjs/config";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  AiAppSignInEndedError,
  EmailChangeRefusedError,
  InMemoryIdentityAdapter,
  WorkOSIdentityAdapter,
} from "./identity.adapter";

// A placeholder key shape, built at runtime; the client is never contacted (calls are stubbed).
const placeholderKey = ["sk", "test", "placeholder"].join("_");
const sampleSession = ["session", "sample", "1"].join("_");

/** The adapter's private WorkOS client, so a test can stand in for the calls it makes. */
const clientOf = (adapter: WorkOSIdentityAdapter) =>
  (
    adapter as unknown as {
      client: {
        post: unknown;
        userManagement: {
          getUser: unknown;
          revokeSession: unknown;
          deleteAuthorizedApplication: unknown;
        };
      };
    }
  ).client;

const withClient = () => {
  const adapter = new WorkOSIdentityAdapter(new ConfigService({ WORKOS_API_KEY: placeholderKey }));
  const client = clientOf(adapter);
  const revoke = vi.fn<(payload: { sessionId: string }) => Promise<void>>();
  client.userManagement.revokeSession = revoke;
  return { adapter, revoke };
};

describe("WorkOSIdentityAdapter.revokeSession", () => {
  afterEach(() => vi.restoreAllMocks());

  it("asks WorkOS to revoke exactly the given session", async () => {
    const { adapter, revoke } = withClient();
    revoke.mockResolvedValue(undefined);
    await expect(adapter.revokeSession(sampleSession)).resolves.toBeUndefined();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith({ sessionId: sampleSession });
  });

  it("treats a 404 or a NotFoundException as already done", async () => {
    const { adapter, revoke } = withClient();
    revoke.mockRejectedValueOnce(Object.assign(new Error("Not Found"), { status: 404 }));
    await expect(adapter.revokeSession(sampleSession)).resolves.toBeUndefined();
    const notFound = new Error("Session not found");
    notFound.name = "NotFoundException";
    revoke.mockRejectedValueOnce(notFound);
    await expect(adapter.revokeSession(sampleSession)).resolves.toBeUndefined();
  });

  it("rethrows any other failure, a 400 or 500 included", async () => {
    const { adapter, revoke } = withClient();
    const bad = Object.assign(new Error("Bad Request"), { status: 400 });
    revoke.mockRejectedValueOnce(bad);
    await expect(adapter.revokeSession(sampleSession)).rejects.toBe(bad);
    const down = Object.assign(new Error("Server Error"), { status: 500 });
    revoke.mockRejectedValueOnce(down);
    await expect(adapter.revokeSession(sampleSession)).rejects.toBe(down);
  });

  it("throws when no WorkOS client is configured, like deleteUser", async () => {
    const adapter = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(adapter.revokeSession(sampleSession)).rejects.toThrow(
      "WorkOS client not configured",
    );
  });
});

const status = (code: number) =>
  Promise.resolve(new Response(code === 204 ? null : "{}", { status: code }));

describe("WorkOSIdentityAdapter.endAppAuthorizations", () => {
  const CLIENT = "https://claude.example/oauth/client-metadata.json";
  const answer = vi.fn<() => Promise<Response>>();
  const requests: Array<{ method?: string; url: string }> = [];
  const adapter = () => {
    vi.stubGlobal("fetch", (url: string | URL, init?: RequestInit) => {
      requests.push({ method: init?.method, url: String(url) });
      return answer();
    });
    return new WorkOSIdentityAdapter(new ConfigService({ WORKOS_API_KEY: placeholderKey }));
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    answer.mockReset();
    requests.length = 0;
  });

  it("ends the user's authorizations of exactly that app, its URL id encoded in the path", async () => {
    answer.mockImplementation(() => status(204));
    await adapter().endAppAuthorizations("user_1", CLIENT);
    expect(requests).toEqual([
      {
        method: "DELETE",
        url: `https://api.workos.com/user_management/users/user_1/authorized_applications/https:%2F%2Fclaude.example%2Foauth%2Fclient-metadata.json`,
      },
    ]);
  });

  it("treats a 404 as already ended", async () => {
    answer.mockImplementation(() => status(404));
    await expect(adapter().endAppAuthorizations("user_1", CLIENT)).resolves.toBeUndefined();
  });

  it("passes an outage on after one attempt, so no late retry ends a newer sign-in", async () => {
    answer.mockImplementation(() => status(503));
    await expect(adapter().endAppAuthorizations("user_1", CLIENT)).rejects.toThrow();
    expect(requests).toHaveLength(1);
  });

  it("throws when no WorkOS client is configured", async () => {
    const unset = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(unset.endAppAuthorizations("user_1", CLIENT)).rejects.toThrow(
      "WorkOS client not configured",
    );
  });
});

describe("WorkOSIdentityAdapter with an environment of its own for AI apps", () => {
  const aiKey = ["sk", "test", "aiapps"].join("_");
  const PEOPLE_API = "https://api.workos.com/user_management/users";
  const PERSON = { id: "sign_in_1", email: "sign_in_1@example.com" };
  const answers = new Map<string, [number, object?]>();
  const calls: Array<string> = [];
  const bodies: Array<unknown> = [];
  const adapter = () => {
    vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
      const place = new Headers(init?.headers).get("Authorization")?.endsWith(aiKey)
        ? "ai"
        : "main";
      const call = `${place} ${init?.method} ${String(url)}`;
      calls.push(call);
      if (typeof init?.body === "string") {
        bodies.push(JSON.parse(init.body));
      }
      const [code, body] = answers.get(call) ?? [404, {}];
      return new Response(code === 204 ? null : JSON.stringify(body ?? {}), {
        status: code,
        headers: { "Content-Type": "application/json" },
      });
    });
    return new WorkOSIdentityAdapter(
      new ConfigService({ WORKOS_API_KEY: placeholderKey, MCP_OAUTH_SIGN_IN_API_KEY: aiKey }),
    );
  };
  const LOOKUP = `ai GET ${PEOPLE_API}/external_id/sign_in_1`;
  const COMPLETE = "ai POST https://api.workos.com/authkit/oauth2/complete";
  afterEach(() => {
    vi.unstubAllGlobals();
    answers.clear();
    calls.length = 0;
    bodies.length = 0;
  });

  it("is off without the key", async () => {
    const without = new WorkOSIdentityAdapter(
      new ConfigService({ WORKOS_API_KEY: placeholderKey }),
    );
    expect(without.finishesAiAppSignIns()).toBe(false);
    await expect(without.finishAiAppSignIn("01ABC", PERSON)).rejects.toThrow("No WorkOS");
    expect(adapter().finishesAiAppSignIns()).toBe(true);
  });

  it("finishes a sign-in there, as the made-up person", async () => {
    answers.set(COMPLETE, [200, { redirect_uri: "https://signin.example/next" }]);
    await expect(adapter().finishAiAppSignIn("01ABC", PERSON)).resolves.toBe(
      "https://signin.example/next",
    );
    expect(calls).toEqual([COMPLETE]);
    expect(bodies).toEqual([
      {
        external_auth_id: "01ABC",
        user: PERSON,
      },
    ]);
  });

  it.each([400, 404, 410])("says the sign-in has ended on a %s", async (code) => {
    answers.set(COMPLETE, [code, {}]);
    await expect(adapter().finishAiAppSignIn("01ABC", PERSON)).rejects.toBeInstanceOf(
      AiAppSignInEndedError,
    );
  });

  it("passes an outage, a refused key or a malformed call on, after one attempt", async () => {
    for (const code of [401, 422, 500]) {
      answers.set(COMPLETE, [code, {}]);
      const error = await adapter()
        .finishAiAppSignIn("01ABC", PERSON)
        .catch((error_: unknown) => error_);
      expect(error).not.toBeInstanceOf(AiAppSignInEndedError);
    }
    expect(calls).toHaveLength(3);
  });

  it("deletes the person of a sign-in there, by the id Flump gave", async () => {
    answers.set(LOOKUP, [200, { id: "user_there" }]);
    answers.set(`ai DELETE ${PEOPLE_API}/user_there`, [200]);
    await adapter().deleteAiAppSignInPerson(PERSON.id);
    expect(calls).toEqual([LOOKUP, `ai DELETE ${PEOPLE_API}/user_there`]);
  });

  it("counts a person who is not there as deleted, and passes an outage on", async () => {
    await expect(adapter().deleteAiAppSignInPerson(PERSON.id)).resolves.toBeUndefined();
    answers.set(LOOKUP, [503, {}]);
    await expect(adapter().deleteAiAppSignInPerson(PERSON.id)).rejects.toThrow();
  });
});

const CHANGED_AT = new Date("2026-12-23T14:00:00.000Z");
const session = (id: string, status = "active", created_at = "2026-12-23T13:59:59.999Z") => ({
  object: "session",
  id,
  status,
  created_at,
});

describe("WorkOSIdentityAdapter.endOtherSessions", () => {
  const revoked: Array<unknown> = [];
  let lists: Array<{ data: Array<object>; after: string | null }> = [];
  const listed: Array<string> = [];
  let refusedId = "";
  const adapter = () => {
    vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
      const { pathname, search } = new URL(String(url));
      if (pathname.endsWith("/sessions/revoke")) {
        const { session_id } = JSON.parse(String(init?.body));
        revoked.push(session_id);
        return new Response("{}", { status: session_id === refusedId ? 400 : 200 });
      }
      listed.push(pathname + search);
      const { data = [], after = null } = lists.shift() ?? {};
      return Response.json({ object: "list", data, list_metadata: { before: null, after } });
    });
    return new WorkOSIdentityAdapter(new ConfigService({ WORKOS_API_KEY: placeholderKey }));
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    revoked.length = 0;
    listed.length = 0;
    refusedId = "";
  });

  it("ends every live session on every page but the one kept", async () => {
    lists = [
      { data: [session("s1"), session("mine"), session("old", "expired")], after: "old" },
      { data: [session("s2"), session("gone", "revoked")], after: null },
    ];
    await adapter().endOtherSessions("user_1", "mine", CHANGED_AT);
    expect(revoked).toEqual(["s1", "s2"]);
    expect(listed).toHaveLength(2);
    expect(listed[0]).toMatch(/^\/user_management\/users\/user_1\/sessions/);
    expect(listed[1]).toContain("after=old");
  });

  it("keeps a session started at or after the cut-off", async () => {
    const later = session("later", "active", "2026-12-23T14:00:30.000Z");
    const same = session("same", "active", "2026-12-23T14:00:00.000Z");
    lists = [{ data: [session("s1"), same, later], after: null }];
    await adapter().endOtherSessions("user_1", "mine", CHANGED_AT);
    expect(revoked).toEqual(["s1"]);
  });

  it("ends every other session, however new, when there is no cut-off", async () => {
    const later = session("later", "active", "2026-12-23T14:00:30.000Z");
    lists = [{ data: [session("s1"), session("mine"), later], after: null }];
    await adapter().endOtherSessions("user_1", "mine");
    expect(revoked).toEqual(["s1", "later"]);
  });

  it("tries them all, then fails, when one cannot be ended", async () => {
    refusedId = "s1";
    lists = [{ data: [session("s1"), session("s2")], after: null }];
    await expect(adapter().endOtherSessions("user_1", "mine", CHANGED_AT)).rejects.toThrow();
    expect(revoked).toEqual(["s1", "s2"]);
  });

  it("throws when no WorkOS client is configured", async () => {
    const unset = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(unset.endOtherSessions("user_1", "mine", CHANGED_AT)).rejects.toThrow(
      "WorkOS client not configured",
    );
  });
});

describe("InMemoryIdentityAdapter.revokeSession", () => {
  it("records the session, or throws the set failure", async () => {
    const fake = new InMemoryIdentityAdapter();
    await fake.revokeSession(sampleSession);
    expect(fake.revokedSessions).toEqual([sampleSession]);
    fake.revokeFailure = new Error("outage");
    await expect(fake.revokeSession("other")).rejects.toThrow("outage");
    expect(fake.revokedSessions).toEqual([sampleSession]);
  });
});

const withGetUser = () => {
  const adapter = new WorkOSIdentityAdapter(new ConfigService({ WORKOS_API_KEY: placeholderKey }));
  const client = clientOf(adapter);
  const getUser =
    vi.fn<(userId: string) => Promise<{ email?: string | null; emailVerified?: boolean } | null>>();
  client.userManagement.getUser = getUser;
  return { adapter, getUser };
};

describe("WorkOSIdentityAdapter.getUserEmail", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns the user email from WorkOS", async () => {
    const { adapter, getUser } = withGetUser();
    const sampleEmail = ["person", "example.com"].join("@");
    getUser.mockResolvedValue({ email: sampleEmail });
    await expect(adapter.getUserEmail("user_1")).resolves.toBe(sampleEmail);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getUser).toHaveBeenCalledWith("user_1");
  });

  it("returns null when the user has no email or WorkOS returns null", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockResolvedValueOnce({ email: null });
    await expect(adapter.getUserEmail("user_1")).resolves.toBeNull();
    getUser.mockResolvedValueOnce(null);
    await expect(adapter.getUserEmail("user_1")).resolves.toBeNull();
  });

  it("returns null when WorkOS answers 404 or NotFoundException", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockRejectedValueOnce(Object.assign(new Error("Not Found"), { status: 404 }));
    await expect(adapter.getUserEmail("user_missing")).resolves.toBeNull();
    const notFound = new Error("User not found");
    notFound.name = "NotFoundException";
    getUser.mockRejectedValueOnce(notFound);
    await expect(adapter.getUserEmail("user_missing")).resolves.toBeNull();
  });

  it("returns null when no WorkOS client is configured", async () => {
    const adapter = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(adapter.getUserEmail("user_1")).resolves.toBeNull();
  });

  it("rethrows non-404 errors", async () => {
    const { adapter, getUser } = withGetUser();
    const outage = Object.assign(new Error("Server Error"), { status: 500 });
    getUser.mockRejectedValueOnce(outage);
    await expect(adapter.getUserEmail("user_1")).rejects.toBe(outage);
  });
});

describe("WorkOSIdentityAdapter.getUserContact", () => {
  afterEach(() => vi.restoreAllMocks());

  type Person = { email?: string | null; firstName?: string | null; lastName?: string | null };
  const withGetUser = () => {
    const adapter = new WorkOSIdentityAdapter(
      new ConfigService({ WORKOS_API_KEY: placeholderKey }),
    );
    const client = clientOf(adapter);
    const getUser = vi.fn<(userId: string) => Promise<Person | null>>();
    client.userManagement.getUser = getUser;
    return { adapter, getUser };
  };
  const sampleEmail = ["person", "example.com"].join("@");

  it("returns the email and the first and last name joined", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockResolvedValue({ email: sampleEmail, firstName: "Ada", lastName: "Lovelace" });
    await expect(adapter.getUserContact("user_1")).resolves.toEqual({
      email: sampleEmail,
      name: "Ada Lovelace",
    });
    expect(getUser).toHaveBeenCalledWith("user_1");
  });

  it("gives a null name when WorkOS has none, and null when there is no email", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockResolvedValueOnce({ email: sampleEmail, firstName: null, lastName: "" });
    await expect(adapter.getUserContact("user_1")).resolves.toEqual({
      email: sampleEmail,
      name: null,
    });
    getUser.mockResolvedValueOnce({ email: null, firstName: "Ada" });
    await expect(adapter.getUserContact("user_1")).resolves.toBeNull();
  });

  it("returns null for an unknown user (404 or NotFoundException), as for an erased account", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockRejectedValueOnce(Object.assign(new Error("Not Found"), { status: 404 }));
    await expect(adapter.getUserContact("user_gone")).resolves.toBeNull();
    const notFound = new Error("User not found");
    notFound.name = "NotFoundException";
    getUser.mockRejectedValueOnce(notFound);
    await expect(adapter.getUserContact("user_gone")).resolves.toBeNull();
  });

  it("throws on an outage rather than reading it as unknown", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockRejectedValueOnce(Object.assign(new Error("Bad Gateway"), { status: 502 }));
    await expect(adapter.getUserContact("user_1")).rejects.toThrow("Bad Gateway");
  });

  it("returns null when no WorkOS client is configured", async () => {
    const adapter = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(adapter.getUserContact("user_1")).resolves.toBeNull();
  });
});

describe("getVerifiedEmail", () => {
  const sampleEmail = ["person", "example.com"].join("@");

  it("gives the address only when WorkOS says it is verified", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockResolvedValueOnce({ email: sampleEmail, emailVerified: true });
    await expect(adapter.getVerifiedEmail("user_1")).resolves.toBe(sampleEmail);
    getUser.mockResolvedValueOnce({ email: sampleEmail, emailVerified: false });
    await expect(adapter.getVerifiedEmail("user_1")).resolves.toBeNull();
    getUser.mockResolvedValueOnce({ email: sampleEmail });
    await expect(adapter.getVerifiedEmail("user_1")).resolves.toBeNull();
  });

  it("throws on an outage, and gives null for an unknown user", async () => {
    const { adapter, getUser } = withGetUser();
    getUser.mockRejectedValueOnce(Object.assign(new Error("Bad Gateway"), { status: 502 }));
    await expect(adapter.getVerifiedEmail("user_1")).rejects.toThrow("Bad Gateway");
    getUser.mockRejectedValueOnce(Object.assign(new Error("Not Found"), { status: 404 }));
    await expect(adapter.getVerifiedEmail("user_gone")).resolves.toBeNull();
  });
});

const withPost = () => {
  const adapter = new WorkOSIdentityAdapter(new ConfigService({ WORKOS_API_KEY: placeholderKey }));
  const post =
    vi.fn<(path: string, body: unknown, options: unknown) => Promise<{ data: unknown }>>();
  clientOf(adapter).post = post;
  return { adapter, post };
};

describe("WorkOSIdentityAdapter email change", () => {
  it("asks WorkOS to send the code, once, and answers when it expires", async () => {
    const { adapter, post } = withPost();
    post.mockResolvedValue({
      data: { object: "email_change", expires_at: "2026-12-23T14:00:00.000Z" },
    });
    await expect(adapter.startEmailChange("user_1", "new@example.test")).resolves.toEqual({
      expiresAt: "2026-12-23T14:00:00.000Z",
    });
    expect(post.mock.calls).toEqual([
      [
        "/user_management/users/user_1/email_change/send",
        { new_email: "new@example.test" },
        { maxRetries: 0 },
      ],
    ]);
  });

  it("confirms with the code and answers the address WorkOS now holds", async () => {
    const { adapter, post } = withPost();
    post.mockResolvedValue({ data: { user: { id: "user_1", email: "new@example.test" } } });
    await expect(adapter.confirmEmailChange("user_1", "123456")).resolves.toBe("new@example.test");
    expect(post.mock.calls).toEqual([
      ["/user_management/users/user_1/email_change/confirm", { code: "123456" }, { maxRetries: 0 }],
    ]);
  });

  it.each([400, 404, 409, 422])("reads a %i as a refusal", async (status) => {
    const { adapter, post } = withPost();
    post.mockRejectedValue(Object.assign(new Error("no"), { status }));
    await expect(adapter.startEmailChange("user_1", "a@example.test")).rejects.toThrow(
      EmailChangeRefusedError,
    );
    await expect(adapter.confirmEmailChange("user_1", "1")).rejects.toThrow(
      EmailChangeRefusedError,
    );
  });

  it.each([401, 403, 429, 500])(
    "rethrows a %i, which says nothing about the person",
    async (status) => {
      const { adapter, post } = withPost();
      const failure = Object.assign(new Error("down"), { status });
      post.mockRejectedValue(failure);
      await expect(adapter.startEmailChange("user_1", "a@example.test")).rejects.toBe(failure);
    },
  );

  it("throws on a confirmation it cannot read, and with no client", async () => {
    const { adapter, post } = withPost();
    post.mockResolvedValue({ data: {} });
    await expect(adapter.confirmEmailChange("user_1", "1")).rejects.toThrow();
    const off = new WorkOSIdentityAdapter(new ConfigService({}));
    await expect(off.confirmEmailChange("user_1", "1")).rejects.toThrow(
      "WorkOS client not configured",
    );
  });
});

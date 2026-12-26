import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { previewGate, previewGateMiddleware } from "./previewGate.js";

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`, "utf8").toString("base64")}`;
// Built at runtime so no literal looks like a committed secret (AGENTS.md section 15).
const PASS = ["sample", "pass"].join(" ");
const ON = { SITE_PREVIEW_PASSWORD: PASS };

describe("previewGate", () => {
  it("lets everything through when SITE_PREVIEW_PASSWORD is unset or empty", () => {
    expect(previewGate({}, "/", undefined)).toBeNull();
    expect(previewGate({ SITE_PREVIEW_PASSWORD: "" }, "/", undefined)).toBeNull();
  });

  it("asks for a password with a Basic challenge when none is given", () => {
    const res = previewGate(ON, "/", undefined);
    expect(res?.status).toBe(401);
    expect(res?.headers["WWW-Authenticate"]).toBe('Basic realm="Flump preview", charset="UTF-8"');
    expect(res?.headers["Cache-Control"]).toBe("no-store");
    expect(res?.headers["Content-Type"]).toBe("text/plain; charset=utf-8");
  });

  it("accepts any user name with the right password when SITE_PREVIEW_USER is unset", () => {
    expect(previewGate(ON, "/", basic("flump", PASS))).toBeNull();
    expect(previewGate(ON, "/", basic("", PASS))).toBeNull();
  });

  it("refuses a password that only shares a prefix or is longer", () => {
    expect(previewGate(ON, "/", basic("flump", `${PASS}x`))?.status).toBe(401);
    expect(previewGate(ON, "/", basic("flump", ""))?.status).toBe(401);
  });

  it("refuses a wrong password and a malformed header", () => {
    expect(previewGate(ON, "/", basic("flump", PASS.slice(0, -1)))?.status).toBe(401);
    expect(previewGate(ON, "/", "Bearer abc")?.status).toBe(401);
    expect(previewGate(ON, "/", `Basic ${btoa("no-colon")}`)?.status).toBe(401);
  });

  it("refuses a wrong password of the right length, however much of it matches", () => {
    // PASS is "sample pass": each guess is also 11 characters long.
    const lastWrong = `${PASS.slice(0, -1)}x`;
    const firstWrong = `x${PASS.slice(1)}`;
    const allWrong = "x".repeat(PASS.length);
    for (const guess of [lastWrong, firstWrong, allWrong]) {
      expect(guess).toHaveLength(PASS.length);
      expect(previewGate(ON, "/", basic("flump", guess))?.status, guess).toBe(401);
    }
  });

  it("refuses the right password followed by null characters, which the padding would hide", () => {
    expect(previewGate(ON, "/", basic("flump", `${PASS}\0`))?.status).toBe(401);
  });

  it("refuses the password sent with no colon before it", () => {
    const bare = `Basic ${Buffer.from(PASS, "utf8").toString("base64")}`;
    expect(previewGate(ON, "/", bare)?.status).toBe(401);
  });

  it("reads the header whatever its case and spacing, and refuses anything around it", () => {
    const encoded = basic("flump", PASS).slice("Basic ".length);
    expect(previewGate(ON, "/", `basic   ${encoded}  `)).toBeNull();
    expect(previewGate(ON, "/", `x Basic ${encoded}`)?.status).toBe(401);
    expect(previewGate(ON, "/", `Basic ${encoded} x`)?.status).toBe(401);
    expect(previewGate(ON, "/", `Basic ${encoded}!`)?.status).toBe(401);
  });

  it("uses SITE_PREVIEW_USER when set", () => {
    const env = { ...ON, SITE_PREVIEW_USER: "marc" };
    expect(previewGate(env, "/", basic("marc", PASS))).toBeNull();
    expect(previewGate(env, "/", basic("flump", PASS))?.status).toBe(401);
    expect(previewGate(env, "/", basic("marcx", PASS))?.status).toBe(401);
  });

  it("keeps a password that contains a colon whole", () => {
    const withColon = ["a", "b"].join(":");
    const env = { SITE_PREVIEW_PASSWORD: withColon };
    expect(previewGate(env, "/x", basic("flump", withColon))).toBeNull();
    expect(previewGate(env, "/x", basic("flump", "a"))?.status).toBe(401);
  });

  it("leaves the health check open and gates every other path", () => {
    expect(previewGate(ON, "/healthz", undefined)).toBeNull();
    expect(previewGate(ON, "/healthz/x", undefined)?.status).toBe(401);
    expect(previewGate(ON, "/robots.txt", undefined)?.status).toBe(401);
  });
});

interface SentResponse {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
}

const run = (
  env: Record<string, string | undefined>,
  authorization?: string,
  {
    gate = previewGateMiddleware(env),
    ip,
    path = "/",
  }: { gate?: ReturnType<typeof previewGateMiddleware>; ip?: string; path?: string } = {},
) => {
  const sent: SentResponse = {};
  let passed = false;
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    set(headers: Record<string, string>) {
      sent.headers = headers;
      return res;
    },
    send(body: string) {
      sent.body = body;
    },
  };
  const req = {
    path,
    ip,
    get: (name: string) => (name === "authorization" ? authorization : undefined),
  };
  gate(req, res, () => {
    passed = true;
  });
  return { passed, sent };
};

describe("previewGateMiddleware", () => {
  it("sends the 401 and stops when the password is missing", () => {
    const { passed, sent } = run(ON);
    expect(passed).toBe(false);
    expect(sent.status).toBe(401);
    expect(sent.body).toBe("Flump is not open yet.");
  });

  it("calls next with the right password", () => {
    expect(run(ON, basic("flump", PASS)).passed).toBe(true);
  });
});

describe("previewGateMiddleware limit on wrong passwords", () => {
  const RIGHT = basic("flump", PASS);
  const WRONG = basic("flump", `${PASS}x`);
  const HOME = "203.0.113.7";

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-26T09:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const gateAfter = (times: number, ip = HOME, authorization: string | undefined = WRONG) => {
    const gate = previewGateMiddleware(ON);
    for (let i = 0; i < times; i++) {
      expect(run(ON, authorization, { gate, ip }).sent.status).toBe(401);
    }
    return gate;
  };

  it("still takes the right password after nine wrong ones", () => {
    expect(run(ON, RIGHT, { gate: gateAfter(9), ip: HOME }).passed).toBe(true);
  });

  it("refuses every password from the address after ten wrong ones, the right one too", () => {
    const gate = gateAfter(10);
    for (const authorization of [WRONG, RIGHT]) {
      const { passed, sent } = run(ON, authorization, { gate, ip: HOME });
      expect(passed).toBe(false);
      expect(sent.status).toBe(429);
      expect(sent.headers?.["Retry-After"]).toBe("900");
      expect(sent.headers?.["Cache-Control"]).toBe("no-store");
    }
  });

  it("opens again once the 15 minutes from the first wrong one are over", () => {
    const gate = gateAfter(10);
    vi.advanceTimersByTime(15 * 60_000 - 1);
    expect(run(ON, RIGHT, { gate, ip: HOME }).sent.status).toBe(429);
    vi.advanceTimersByTime(1);
    expect(run(ON, RIGHT, { gate, ip: HOME }).passed).toBe(true);
  });

  it("does not count a request that gives no password", () => {
    const gate = previewGateMiddleware(ON);
    for (let i = 0; i < 11; i++) {
      expect(run(ON, undefined, { gate, ip: HOME }).sent.status).toBe(401);
    }
    expect(run(ON, RIGHT, { gate, ip: HOME }).passed).toBe(true);
  });

  it("counts each address alone, and keeps the health check open", () => {
    const gate = gateAfter(10);
    expect(run(ON, RIGHT, { gate, ip: "203.0.113.8" }).passed).toBe(true);
    expect(run(ON, WRONG, { gate, ip: HOME, path: "/healthz" }).passed).toBe(true);
  });

  it("counts an IPv6 network as one address, and an IPv4 address written as IPv6 whole", () => {
    const network = gateAfter(10, "2001:db8:1:2:3:4:5:6");
    expect(run(ON, RIGHT, { gate: network, ip: "2001:db8:1:2:a:b:c:d" }).sent.status).toBe(429);
    expect(run(ON, RIGHT, { gate: network, ip: "2001:db8:1:3:3:4:5:6" }).passed).toBe(true);
    const mapped = gateAfter(10, "::ffff:203.0.113.7");
    expect(run(ON, RIGHT, { gate: mapped, ip: "::ffff:203.0.113.7" }).sent.status).toBe(429);
    expect(run(ON, RIGHT, { gate: mapped, ip: "::ffff:203.0.113.8" }).passed).toBe(true);
  });

  it.each([
    ["2001:db8::1:0:0:1", "2001:db8::2:0:0:1", "2001:db8:0:1::1"],
    ["2001:db8::1", "2001:DB8:0:0:ffff::", "2001:db8:1::1"],
    ["2001:db8:1:2::", "2001:0db8:0001:0002::9", "2001:db8:1:20::"],
    ["::1", "::2:0:0:1", "0:0:0:1::1"],
    ["fe80::1%eth0", "fe80::2", "fe80:0:0:1::1"],
    ["::ffff:203.0.113.7", "203.0.113.7", "203.0.113.8"],
    ["::ffff:cb00:7107", "203.0.113.7", "::ffff:cb00:7108"],
  ])("counts %s with %s, however it is written, and apart from %s", (ip, same, other) => {
    const gate = gateAfter(10, ip);
    expect(run(ON, RIGHT, { gate, ip: same }).sent.status).toBe(429);
    expect(run(ON, RIGHT, { gate, ip: other }).passed).toBe(true);
  });

  it("forgets the oldest address, never the newest, once it holds ten thousand", () => {
    const gate = gateAfter(10);
    for (let i = 0; i < 9999; i++) {
      run(ON, WRONG, { gate, ip: `10.0.${Math.floor(i / 256)}.${i % 256}` });
    }
    expect(run(ON, RIGHT, { gate, ip: HOME }).sent.status).toBe(429);
    run(ON, WRONG, { gate, ip: "198.51.100.1" });
    expect(run(ON, RIGHT, { gate, ip: HOME }).passed).toBe(true);
  });
});

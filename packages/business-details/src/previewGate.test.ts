import { describe, expect, it } from "vite-plus/test";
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

const run = (env: Record<string, string | undefined>, authorization?: string) => {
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
    path: "/",
    get: (name: string) => (name === "authorization" ? authorization : undefined),
  };
  previewGateMiddleware(env)(req, res, () => {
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

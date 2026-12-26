// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import sirv from "sirv";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { securityTxtRouter } from "./ops";
import { buildSecurityTxt, CLIENT_FILE_OPTIONS, normaliseSecurityContact } from "./security";

type Env = Record<string, string | undefined>;

const servers: Array<{ close: () => void }> = [];
const publicDir = path.resolve(import.meta.dirname, "../public");

async function start(env: Env, now?: () => Date, dir = publicDir) {
  const app = express();
  app.use(securityTxtRouter(env, now));
  app.use(sirv(dir, CLIENT_FILE_OPTIONS) as express.RequestHandler);
  app.use((_req, res) => {
    res.status(200).type("html").end("<html>spa</html>");
  });
  const server = await new Promise<import("node:http").Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  servers.push(server);
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("expected the test server to listen on a TCP port");
  }
  const port = address.port;
  return `http://127.0.0.1:${port}`;
}

afterEach(() => {
  for (const s of servers.splice(0)) {
    s.close();
  }
});

describe("static security.txt", () => {
  it("ships a valid RFC 9116 security.txt with no placeholder contact (E36)", () => {
    const dir = import.meta.dirname;
    const file = path.resolve(dir, "../public/.well-known/security.txt");
    expect(existsSync(file)).toBe(true);
    const text = readFileSync(file, "utf8");
    expect(text).toMatch(/^Contact: https:\/\//m);
    expect(text).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/m);
    expect(text).toMatch(/^Preferred-Languages: en$/m);
    expect(text).not.toMatch(/example\.invalid|PLACEHOLDER|flump\.(app|co\.uk)/);
  });
});

describe("the client build's dotfiles", () => {
  it("serves .well-known and leaves every other one to the page handler", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "flump-client-"));
    try {
      for (const [folder, file] of [
        [".vite", "manifest.json"],
        [".well-known", "assetlinks.json"],
        ["assets", ".hidden"],
      ] as const) {
        mkdirSync(path.join(dir, folder));
        writeFileSync(path.join(dir, folder, file), "from the build");
      }
      writeFileSync(path.join(dir, ".env.sample"), "from the build");
      const base = await start({}, undefined, dir);
      const text = async (url: string) => (await fetch(`${base}${url}`)).text();
      expect(await text("/.well-known/assetlinks.json")).toBe("from the build");
      for (const url of ["/.vite/manifest.json", "/assets/.hidden", "/.env.sample"]) {
        expect(await text(url), url).toBe("<html>spa</html>");
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("normaliseSecurityContact", () => {
  it.each([
    ["security@example.com", "mailto:security@example.com"],
    ["mailto:security@example.com", "mailto:security@example.com"],
    ["https://example.test/report", "https://example.test/report"],
    ["  https://example.test/report  ", "https://example.test/report"],
  ])("accepts %j", (input, expected) => {
    expect(normaliseSecurityContact(input)).toBe(expected);
  });

  it.each([
    undefined,
    "",
    "   ",
    "not a contact",
    "http://insecure.example",
    "javascript:alert(1)",
    "a@b.c\nPolicy: https://evil.example",
    "https://x.example/\r\nContact: mailto:evil@x.example",
  ])("rejects %j", (input) => {
    expect(normaliseSecurityContact(input)).toBeNull();
  });
});

describe("buildSecurityTxt", () => {
  const now = new Date("2026-11-12T10:00:00.000Z");
  const text = buildSecurityTxt("mailto:security@example.com", now);

  it("has the RFC 9116 fields", () => {
    expect(text).toMatch(/^Contact: mailto:security@example\.com$/m);
    expect(text).toMatch(/^Preferred-Languages: en$/m);
    expect(text).not.toMatch(/^(Policy|Canonical):/m);
    expect(text).not.toMatch(/example\.invalid|PLACEHOLDER/);
  });

  it("expires about a year after now, in RFC 3339 form", () => {
    const m = /^Expires: (.+)$/m.exec(text);
    expect(m?.[1]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(m?.[1]).toBe("2027-11-12T10:00:00.000Z");
  });
});

describe("GET /.well-known/security.txt", () => {
  it("serves the business-details security contact when SECURITY_CONTACT is unset", async () => {
    const base = await start({});
    const res = await fetch(`${base}/.well-known/security.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    const body = await res.text();
    expect(body).toMatch(/^Contact: mailto:security@flump\.io$/m);
    expect(body).not.toContain("<html>spa</html>");
  });

  it("ignores invalid SECURITY_CONTACT and serves the static file instead", async () => {
    const base = await start({ SECURITY_CONTACT: "nonsense" });
    const res = await fetch(`${base}/.well-known/security.txt`);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("nonsense");
    expect(body).toMatch(/^Contact: https:\/\//m);
  });

  it("serves text/plain with the contact when SECURITY_CONTACT is set", async () => {
    const base = await start(
      { SECURITY_CONTACT: "security@example.com" },
      () => new Date("2026-01-01T00:00:00.000Z"),
    );
    const res = await fetch(`${base}/.well-known/security.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    const body = await res.text();
    expect(body).toMatch(/^Contact: mailto:security@example\.com$/m);
    expect(body).toMatch(/^Expires: 2027-01-01T00:00:00\.000Z$/m);
  });
});

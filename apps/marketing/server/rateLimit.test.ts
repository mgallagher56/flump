// @vitest-environment node
import type { Server } from "node:http";
import express from "express";
import rateLimit from "express-rate-limit";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { pageRateLimit } from "./rateLimit";

const servers: Array<Server> = [];

afterEach(() => {
  for (const s of servers.splice(0)) {
    s.close();
  }
});

async function start(limit: number): Promise<string> {
  const app = express();
  app.get("/healthz", (_req, res) => {
    res.end("ok");
  });
  app.use(rateLimit(pageRateLimit({ limit })));
  app.get("/", (_req, res) => {
    res.type("html").end("<html>page</html>");
  });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  servers.push(server);
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("expected the test server to listen on a TCP port");
  }
  return `http://127.0.0.1:${address.port}`;
}

describe("pageRateLimit", () => {
  it("allows up to the limit then answers 429 in plain text with Retry-After", async () => {
    const base = await start(2);
    expect((await fetch(base)).status).toBe(200);
    expect((await fetch(base)).status).toBe(200);
    const blocked = await fetch(base);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await blocked.text()).toBe("Too Many Requests");
  });

  it("leaves routes mounted before it unlimited", async () => {
    const base = await start(1);
    await fetch(base);
    expect((await fetch(base)).status).toBe(429);
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
  });

  it("defaults to 120 requests a minute", () => {
    expect(pageRateLimit()).toMatchObject({ limit: 120, windowMs: 60_000 });
  });
});

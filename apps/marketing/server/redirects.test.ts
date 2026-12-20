// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LEARN_SLUGS } from "@repo/ui/learn";
import { TOOL_SLUG_ALIASES, TOOL_SLUGS } from "@repo/ui/tools";
import express from "express";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { redirectMiddleware, redirectTarget } from "./redirects";

/** The web app's address, passed in so the table does not depend on the environment. */
const APP = "https://app.example.test";

const servers: Array<{ close: () => void }> = [];

/** The middleware in front of a stand-in SSR handler, as server.ts mounts it. */
async function start() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });
  app.use(redirectMiddleware(APP));
  app.use((_req, res) => {
    res.status(200).type("html").end("<html>page</html>");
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

describe("redirectTarget", () => {
  it.each(["/mcp", "/mcp/", "/MCP", "/Mcp//", "//mcp", "/mcp?utm=1", "/mcp#setup", "/%6Dcp"])(
    "sends %s to the AI connection page",
    (url) => {
      expect(redirectTarget(url, APP)).toBe("/features/ai-connection");
    },
  );

  // The interactive preview page was dropped for Join the waitlist (owner, 20 Dec 2026).
  it.each(["/preview", "/preview/", "/Preview", "/preview#preview-section-dashboard-title"])(
    "sends %s to the home page",
    (url) => {
      expect(redirectTarget(url, APP)).toBe("/");
    },
  );

  it.each(["/tools", "/tools/", "/TOOLS"])("sends %s to the web app's calculators", (url) => {
    expect(redirectTarget(url, APP)).toBe("https://app.example.test/tools");
  });

  // Written out by hand (plan section 4.4), so the table cannot pass by agreeing with itself.
  it.each([
    // The eight canonical slugs, each to itself in the web app.
    ["uk-pay-rise-take-home-calculator", "uk-pay-rise-take-home-calculator"],
    [
      "uk-student-loan-overpay-or-invest-calculator",
      "uk-student-loan-overpay-or-invest-calculator",
    ],
    ["section-24-landlord-tax-calculator", "section-24-landlord-tax-calculator"],
    ["uk-100k-tax-trap-calculator", "uk-100k-tax-trap-calculator"],
    ["uk-debt-snowball-vs-avalanche-calculator", "uk-debt-snowball-vs-avalanche-calculator"],
    [
      "0-percent-balance-transfer-payoff-calculator",
      "0-percent-balance-transfer-payoff-calculator",
    ],
    ["overdraft-cost-and-payoff-calculator", "overdraft-cost-and-payoff-calculator"],
    ["mortgage-overpayment-vs-isa-calculator", "mortgage-overpayment-vs-isa-calculator"],
    // Every alias, to its canonical slug.
    ["mortgage-overpay-vs-isa", "mortgage-overpayment-vs-isa-calculator"],
    ["section-24-landlord-calculator", "section-24-landlord-tax-calculator"],
    ["mortgage-overpay-vs-isa-calculator", "mortgage-overpayment-vs-isa-calculator"],
    ["zero-percent-balance-transfer-calculator", "0-percent-balance-transfer-payoff-calculator"],
    ["landlord-section-24-tax-calculator", "section-24-landlord-tax-calculator"],
    ["overdraft-interest-calculator", "overdraft-cost-and-payoff-calculator"],
    ["student-loan-plan-2-calculator", "uk-student-loan-overpay-or-invest-calculator"],
  ])("sends /tools/%s to the web app's /tools/%s", (slug, canonical) => {
    const target = `https://app.example.test/tools/${canonical}`;
    expect(redirectTarget(`/tools/${slug}`, APP)).toBe(target);
    expect(redirectTarget(`/tools/${slug.toUpperCase()}/`, APP)).toBe(target);
  });

  it("covers every catalogue slug and alias, so none can answer 404", () => {
    for (const slug of [...TOOL_SLUGS, ...Object.keys(TOOL_SLUG_ALIASES)]) {
      expect(redirectTarget(`/tools/${slug}`, APP), slug).toMatch(
        /^https:\/\/app\.example\.test\/tools\/[a-z0-9-]+$/,
      );
    }
  });

  it("sends /learn and each guide to the money guides in the web app", () => {
    expect(redirectTarget("/learn", APP)).toBe("https://app.example.test/learn");
    expect(redirectTarget("/Learn/", APP)).toBe("https://app.example.test/learn");
    for (const slug of LEARN_SLUGS) {
      expect(redirectTarget(`/learn/${slug}`, APP)).toBe(`https://app.example.test/learn/${slug}`);
    }
  });

  it.each([
    "/",
    "/learn/nope",
    "/features/ai-connection",
    "/mcp/setup",
    "/mcpx",
    "/pricing",
    "/tools/nope",
    "/tools/uk-pay-rise-take-home-calculator/extra",
    "/%E0%A4%A",
    "//evil.example/mcp",
  ])("leaves %s alone", (url) => {
    expect(redirectTarget(url, APP)).toBeUndefined();
  });
});

describe("redirectMiddleware", () => {
  it("answers /mcp with a 301 to /features/ai-connection, with the headers and without the query", async () => {
    const base = await start();
    const res = await fetch(`${base}/mcp?ref=app`, { redirect: "manual" });
    expect(res.status).toBe(301);
    // The target comes from the table alone, never from the request.
    expect(res.headers.get("location")).toBe("/features/ai-connection");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=31536000");
  });

  it("answers a HEAD request the same way", async () => {
    const base = await start();
    const res = await fetch(`${base}/MCP/`, { method: "HEAD", redirect: "manual" });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/features/ai-connection");
  });

  it("answers a former calculator page with a 301 to the same calculator in the web app", async () => {
    const base = await start();
    const res = await fetch(`${base}/tools/overdraft-interest-calculator?x=1`, {
      redirect: "manual",
    });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(
      "https://app.example.test/tools/overdraft-cost-and-payoff-calculator",
    );
    expect((await fetch(`${base}/tools/nope`, { redirect: "manual" })).status).toBe(200);
  });

  it("passes other methods and other paths through", async () => {
    const base = await start();
    expect((await fetch(`${base}/mcp`, { method: "POST", redirect: "manual" })).status).toBe(200);
    expect((await fetch(`${base}/pricing`, { redirect: "manual" })).status).toBe(200);
  });
});

describe("server.ts", () => {
  it("mounts the redirects after the security headers and ops routes, before analytics and SSR", () => {
    const source = readFileSync(fileURLToPath(new URL("../server.ts", import.meta.url)), "utf8");
    const at = (needle: string) => {
      const index = source.indexOf(needle);
      expect(index, needle).toBeGreaterThan(-1);
      return index;
    };
    const headers = at("securityHeaders(buildCsp(");
    const ops = at("registerOps(app);");
    const redirects = at("app.use(redirectMiddleware());");
    const analytics = at("app.use(analyticsMiddleware());");
    const ssr = at("app.use(async (req, res) => {");
    expect(headers).toBeLessThan(ops);
    expect(ops).toBeLessThan(redirects);
    expect(redirects).toBeLessThan(analytics);
    expect(analytics).toBeLessThan(ssr);
  });
});

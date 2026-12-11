import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { routes } from "../../packages/api-contract/src/manifest";

const ROOT = resolve(import.meta.dir, "../..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

type RailwayConfig = {
  build?: { dockerfilePath?: string; watchPatterns?: Array<string> };
  deploy?: { healthcheckPath?: string; drainingSeconds?: number };
  variables?: unknown;
  environments?: Record<string, { build?: { watchPatterns?: Array<string> } }>;
};

const SERVICES = ["backend", "web", "marketing"] as const;
const load = (s: string): RailwayConfig => JSON.parse(read(`apps/${s}/railway.json`));

const SECRET_LIKE = [
  /sk_(live|test)_/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /postgres(ql)?:\/\//i,
  /\b(password|secret|api[_-]?key|token)\b"?\s*:/i,
  /"[A-Za-z0-9+_-]{32,}={0,2}"/, // long opaque value; paths/globs contain "/", "*" or "."
];

describe.each(SERVICES)("railway.json (%s)", (service) => {
  const cfg = load(service);

  test("dockerfilePath exists", () => {
    const path = cfg.build?.dockerfilePath;
    expect(path).toBe(`apps/${service}/Dockerfile`);
    expect(existsSync(resolve(ROOT, path ?? ""))).toBe(true);
  });

  test("healthcheck path is served", () => {
    const path = cfg.deploy?.healthcheckPath as string;
    expect(path).toBeDefined();
    if (service === "backend") {
      expect(routes.app.ready.method).toBe("GET");
      expect(`/${routes.app.ready.path}`).toBe(path);
    } else if (service === "web") {
      expect(path).toBe("/healthz");
      expect(existsSync(resolve(ROOT, "apps/web/app/routes/healthz.ts"))).toBe(true);
    } else {
      expect(read("apps/marketing/server/ops.ts")).toContain(`"${path}"`);
    }
  });

  test("drainingSeconds is a non-negative number", () => {
    const d = cfg.deploy?.drainingSeconds;
    expect(typeof d).toBe("number");
    expect(d).toBeGreaterThanOrEqual(0);
  });

  test("has no variables and nothing secret-like", () => {
    expect(cfg.variables).toBeUndefined();
    const raw = read(`apps/${service}/railway.json`);
    for (const re of SECRET_LIKE) {
      expect(raw).not.toMatch(re);
    }
  });
});

describe("environment overrides and drain values", () => {
  test("backend staging watches every commit", () => {
    expect(load("backend").environments?.staging?.build?.watchPatterns).toEqual(["**"]);
  });
  test("backend production watch pattern is the changelog", () => {
    expect(load("backend").build?.watchPatterns).toEqual(["apps/backend/CHANGELOG.md"]);
  });
  test("drain: backend 15, web 15, marketing 0", () => {
    expect(load("backend").deploy?.drainingSeconds).toBe(15);
    expect(load("web").deploy?.drainingSeconds).toBe(15);
    expect(load("marketing").deploy?.drainingSeconds).toBe(0);
  });
});

// The marketing site as a static Railway website (apps/marketing/server/prerender.ts): Railpack
// runs the same build as the Dockerfile and the edge serves apps/marketing/dist/static.
const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

describe("railway.website.json (marketing static site)", () => {
  const raw = read("apps/marketing/railway.website.json");
  const cfg: unknown = JSON.parse(raw);
  const buildCommand =
    isObject(cfg) &&
    "build" in cfg &&
    isObject(cfg.build) &&
    "buildCommand" in cfg.build &&
    typeof cfg.build.buildCommand === "string"
      ? cfg.build.buildCommand
      : "<none>";

  test("builds with Railpack and has no start command, so no container runs", () => {
    expect(cfg).toMatchObject({ build: { builder: "RAILPACK" } });
    expect(cfg).not.toHaveProperty("deploy");
  });

  test("runs the marketing build, whose last steps write dist/static and run the launch guard", () => {
    expect(buildCommand).toContain("bun turbo run build --filter=marketing...");
    const pkg: unknown = JSON.parse(read("apps/marketing/package.json"));
    expect(pkg).toMatchObject({
      scripts: {
        build: expect.stringMatching(
          /bun run build:static && bun \.\.\/\.\.\/scripts\/check-launch-placeholders\.ts dist$/,
        ),
        "build:static": "bun server/prerender.ts",
      },
    });
  });

  test("the Dockerfile runs the same build", () => {
    expect(read("apps/marketing/Dockerfile")).toContain(buildCommand);
  });

  test("has no variables and nothing secret-like", () => {
    expect(cfg).not.toHaveProperty("variables");
    for (const re of SECRET_LIKE) {
      expect(raw).not.toMatch(re);
    }
  });
});

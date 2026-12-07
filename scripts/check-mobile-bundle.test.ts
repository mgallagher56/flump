import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkBundle,
  checkExportEnv,
  checkSourceMap,
  DEV_ONLY_MARKERS,
  exportEnv,
  FIXTURE_MARKERS,
  findBundles,
  PRODUCTION_MARKER,
  packagesBundledTwice,
  SECRET_PATTERNS,
} from "./check-mobile-bundle";

/** A secret-shaped tail of 3n letters and digits. */
const tail = (n: number) => "Ab3".repeat(n);
/** A localhost URL, put together at run time. */
const local = (rest: string) => ["http:", "", `localhost:${rest}`].join("/");
const bundle = (text: string) => Buffer.from(`\u0000HBC${text}\u0000`, "latin1");

/** A bundle of n near-misses of each secret pattern. */
const near = (n: number) =>
  bundle(
    `${PRODUCTION_MARKER} ${"sk_live_".repeat(n)}${"eyJ".repeat(n)}.eyJ ${"-----BEGIN ".repeat(n)}`,
  );
/** The best of three timed bundle searches, in milliseconds. */
const fastest = (input: Buffer) =>
  Math.min(
    ...[0, 1, 2].map(() => {
      const started = performance.now();
      checkBundle("a.hbc", input);
      return performance.now() - started;
    }),
  );

describe("checkBundle", () => {
  test("passes a bundle with the tagline and no dev-only text", () => {
    expect(checkBundle("a.hbc", bundle(`x ${PRODUCTION_MARKER} y`))).toEqual([]);
  });

  test.each(DEV_ONLY_MARKERS)("fails a bundle that contains %p", (marker) => {
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${marker}`))).toEqual([
      { file: "a.hbc", problem: `contains development-only text "${marker}"` },
    ]);
  });

  test.each(FIXTURE_MARKERS)("fails a bundle that contains the e2e fixture marker %p", (marker) => {
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} http://${marker}/v1`))).toEqual([
      { file: "a.hbc", problem: `contains e2e fixture text "${marker}"` },
    ]);
  });

  test("names the fixture address and the control route prefix", () => {
    expect([...FIXTURE_MARKERS]).toEqual(["10.0.2.2:8787", "__fixture"]);
  });

  test("fails a bundle without the tagline, so an empty or unreadable file cannot pass", () => {
    expect(checkBundle("a.hbc", bundle("nothing here"))).toEqual([
      { file: "a.hbc", problem: `does not contain "${PRODUCTION_MARKER}"` },
    ]);
  });
});

describe("checkBundle secret search", () => {
  // Every secret-shaped fixture is put together at run time, so secret scanners (GitGuardian,
  // gitleaks) reading this file find no secret in it.
  const cases: Array<[string, string]> = [
    ["a WorkOS or Stripe style secret key", ["sk", "live", tail(8)].join("_")],
    ["a WorkOS or Stripe style test key", ["sk", "test", tail(8)].join("_")],
    ["a Flump MCP token", ["flp", tail(8)].join("_")],
    ["a JWT", ["ey", "J", tail(4), ".ey", "J", tail(4), ".sig"].join("")],
    [
      "a JWT glued after token characters (Hermes packs strings with no separator)",
      ["scroll", "Height", "ey", "J", tail(4), ".ey", "J", tail(4), ".sig"].join(""),
    ],
    ["a private key", ["-----BEGIN", "RSA", "PRIVATE", "KEY-----"].join(" ")],
    [
      "a localhost URL with a port (the local backend)",
      ["http:", "", "localhost:4000/v1"].join("/"),
    ],
    ["a loopback IPv4 URL with a port", ["http:", "", "127.0.0.1:8080/v1"].join("/")],
    ["a loopback IPv6 URL with a port", ["http:", "", "[::1]:4000"].join("/")],
  ];

  test.each(cases)(
    "fails a bundle that contains %s, naming the pattern but not the value",
    (_name, secret) => {
      const findings = checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} "${secret}"`));
      expect(findings).toHaveLength(1);
      expect(findings[0]?.problem).toMatch(/^contains a secret-shaped string \(.+\)$/);
      expect(findings[0]?.problem).not.toContain(secret);
    },
  );

  test("has one failing case per pattern", () => {
    const named = new Set(
      cases.flatMap(([, secret]) =>
        SECRET_PATTERNS.filter(({ search }) => search(secret).length > 0).map(({ name }) => name),
      ),
    );
    expect([...named].sort()).toEqual(SECRET_PATTERNS.map(({ name }) => name).sort());
  });

  test.each([
    ["the bare word localhost (config.ts LOCAL_HOSTS)", '["localhost","127.0.0.1"]'],
    ["an https URL", ["https:", "", "app.flump.example/v1"].join("/")],
    ["a short sk_ word", "sk_live_short"],
    ["a public key header", ["-----BEGIN", "PUBLIC", "KEY-----"].join(" ")],
  ])("passes a bundle that contains %s", (_name, text) => {
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${text}`))).toEqual([]);
  });

  test.each([
    ["the dev server fallback of React Native and Expo", local("8081/")],
    ["expo-router's bare web origin, next to the next string in the table", `${local("3000")}get`],
  ])("passes %s", (_name, text) => {
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${text}`))).toEqual([]);
  });

  test.each([
    ["port 3000 with a path (an API base, not expo-router's origin)", local("3000/v1")],
    ["port 8081 with no slash", `${local("8081")} `],
    ["another port beside an allowed fallback", `${local("8081/")} ${local("4000")}`],
  ])("still fails %s", (_name, text) => {
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${text}`))).toEqual([
      { file: "a.hbc", problem: "contains a secret-shaped string (local URL with a port)" },
    ]);
  });

  test("searches a long run of near-misses in linear time", () => {
    // Compared with itself at a tenth of the size, not with a wall clock: a quadratic search takes
    // about 100 times as long on ten times the input, a linear one about 10. Best of three runs.
    const small = fastest(near(4000));
    const large = fastest(near(40_000));
    // 40 leaves room for a noisy CI runner while still far below the quadratic 100; the 5 ms
    // floor keeps a near-zero small run from turning the ratio into noise.
    expect(large).toBeLessThan(Math.max(small, 5) * 40);
  });
});

describe("the export's environment (what Expo inlined as EXPO_PUBLIC_*)", () => {
  const prod = ["https:", "", "api.flump.example"].join("/");

  test("expo-router's bare origin passes the bundle search, so the same bytes from our own dev API need this check", () => {
    // Hermes keeps one copy of a repeated string, so the bundle cannot tell the two apart.
    expect(checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${local("3000")}get`))).toEqual([]);
    expect(checkExportEnv({ EXPO_PUBLIC_API_URL: local("3000") })).toEqual([
      {
        file: "export environment",
        problem: "EXPO_PUBLIC_API_URL is a plain HTTP or local address",
      },
    ]);
  });

  test.each([
    ["the dev API on another port", "EXPO_PUBLIC_API_URL", local("4000/v1")],
    ["HTTPS to localhost", "EXPO_PUBLIC_API_URL", ["https:", "", "localhost:3000"].join("/")],
    [
      "the Android emulator's host",
      "EXPO_PUBLIC_API_URL",
      ["http:", "", "10.0.2.2:8787"].join("/"),
    ],
    ["a Bonjour name", "EXPO_PUBLIC_WEB_APP_URL", ["https:", "", "my-mac.local"].join("/")],
    ["plain HTTP anywhere", "EXPO_PUBLIC_MARKETING_URL", ["http:", "", "flump.example"].join("/")],
    ["a WorkOS override to a local host", "EXPO_PUBLIC_WORKOS_API_URL", local("8787")],
  ])("fails %s, naming the variable but not the value", (_name, key, value) => {
    const findings = checkExportEnv({ [key]: value });
    expect(findings).toEqual([
      { file: "export environment", problem: `${key} is a plain HTTP or local address` },
    ]);
    expect(findings[0]?.problem).not.toContain(value);
  });

  test("passes HTTPS production addresses, unset values and values that are not addresses", () => {
    expect(
      checkExportEnv({
        EXPO_PUBLIC_API_URL: ` ${prod} `,
        EXPO_PUBLIC_WEB_APP_URL: undefined,
        EXPO_PUBLIC_WORKOS_CLIENT_ID: "client_ABC123",
        PATH: "/usr/bin",
        HOME_URL: local("3000"),
      }),
    ).toEqual([]);
  });

  test("a bundle must carry the API address the environment names, so the check reads the export's environment", () => {
    expect(
      checkBundle("a.hbc", bundle(`${PRODUCTION_MARKER} ${prod}`), { EXPO_PUBLIC_API_URL: prod }),
    ).toEqual([]);
    expect(checkBundle("a.hbc", bundle(PRODUCTION_MARKER), { EXPO_PUBLIC_API_URL: prod })).toEqual([
      {
        file: "a.hbc",
        problem:
          "does not contain the EXPO_PUBLIC_API_URL of this environment (built with another?)",
      },
    ]);
  });

  test("reads the app's .env files as Expo's export does, the shell's own values first", () => {
    const app = mkdtempSync(join(tmpdir(), "mobile-app-"));
    writeFileSync(join(app, ".env"), "EXPO_PUBLIC_A=env\nEXPO_PUBLIC_B=env\nEXPO_PUBLIC_C=env\n");
    writeFileSync(join(app, ".env.production"), "EXPO_PUBLIC_B=production\n");
    writeFileSync(
      join(app, ".env.local"),
      "# a comment\nexport EXPO_PUBLIC_C='local'\nEXPO_PUBLIC_D=\"local\" # note\n",
    );
    writeFileSync(join(app, ".env.production.local"), "EXPO_PUBLIC_D=production-local\n");
    expect(exportEnv(app, { EXPO_PUBLIC_A: "shell" })).toEqual({
      EXPO_PUBLIC_A: "shell",
      EXPO_PUBLIC_B: "production",
      EXPO_PUBLIC_C: "local",
      EXPO_PUBLIC_D: "production-local",
    });
  });
});

describe("findBundles", () => {
  test("finds each platform's bundle and reports a missing platform as empty", () => {
    const dist = mkdtempSync(join(tmpdir(), "mobile-dist-"));
    mkdirSync(join(dist, "_expo/static/js/ios"), { recursive: true });
    writeFileSync(join(dist, "_expo/static/js/ios/entry-abc.hbc"), "x");
    writeFileSync(join(dist, "_expo/static/js/ios/entry-abc.hbc.map"), "x");
    expect(findBundles(dist)).toEqual([
      { platform: "ios", files: [join(dist, "_expo/static/js/ios/entry-abc.hbc")] },
      { platform: "android", files: [] },
    ]);
  });
});

describe("source map check (one copy of each package)", () => {
  const one = "/node_modules/.bun/expo@58.0.26+aaa/node_modules/expo/build/Expo.js";
  const sameInstall = "/node_modules/.bun/expo@58.0.26+aaa/node_modules/expo/virtual/streams.js";
  const otherInstall = "/node_modules/.bun/expo@58.0.26+bbb/node_modules/expo/build/Expo.js";
  const scoped = "/node_modules/.bun/@expo+log-box@58.0.15+ccc/node_modules/@expo/log-box/index.js";

  test("one install per package passes", () => {
    const map = JSON.stringify({
      sources: [one, sameInstall, scoped, "/apps/mobile/app/index.tsx"],
    });
    expect(checkSourceMap("a.hbc", map)).toEqual([]);
  });

  test("the same package from two installs fails, even at the same version", () => {
    expect(packagesBundledTwice([one, otherInstall, scoped])).toEqual(
      new Map([["expo", [".bun/expo@58.0.26+aaa", ".bun/expo@58.0.26+bbb"]]]),
    );
    expect(checkSourceMap("a.hbc", JSON.stringify({ sources: [one, otherInstall] }))).toEqual([
      {
        file: "a.hbc",
        problem:
          "bundles expo from more than one install: .bun/expo@58.0.26+aaa, .bun/expo@58.0.26+bbb",
      },
    ]);
  });

  test("a missing, broken or empty source map fails rather than passing", () => {
    expect(checkSourceMap("a.hbc", undefined)[0]?.problem).toBe("has no source map next to it");
    expect(checkSourceMap("a.hbc", "{")[0]?.problem).toBe(
      "has a source map that is not valid JSON",
    );
    expect(
      checkSourceMap("a.hbc", JSON.stringify({ sources: ["/apps/mobile/a.ts"] }))[0]?.problem,
    ).toBe("has a source map that lists no installed package");
  });

  test("a copy outside the Bun store still counts as a second install", () => {
    expect(packagesBundledTwice([one, "/apps/mobile/node_modules/expo/build/Expo.js"])).toEqual(
      new Map([["expo", [".bun/expo@58.0.26+aaa", "/apps/mobile/node_modules/expo"]]]),
    );
  });

  test("a workspace package bundled from both src and dist fails", () => {
    expect(
      packagesBundledTwice([
        "/packages/tokens/dist/native.generated.js",
        "/packages/tokens/src/native.generated.ts",
      ]),
    ).toEqual(new Map([["workspace:tokens", ["packages/tokens/dist", "packages/tokens/src"]]]));
  });

  test("the app's own files and Metro's shims are not packages", () => {
    expect(
      packagesBundledTwice(["/apps/mobile/app/index.tsx", "\u0000shim:HMRClientProdShim.js"]),
    ).toEqual(new Map());
  });
});

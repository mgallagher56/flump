/**
 * Mobile bundle search (E12 S1a, S1b): after `expo export`, fails when a production bundle carries
 * development-only code or a secret-shaped string (S18). The engine check screen, the tax vector catalogue and the gallery must be stripped by
 * the `__DEV__` guards; a known production string must be present, so a search that reads nothing
 * cannot pass by accident.
 *
 * It also reads each bundle's source map and fails if any package was bundled from more than one
 * install. That is the claim behind the expo-doctor duplicate tolerance in scripts/run-expo-doctor.ts:
 * Bun's isolated linker leaves same-version copies on disk, but Metro must bundle only one.
 *
 *   bun scripts/check-mobile-bundle.ts apps/mobile/dist
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Strings that only development code contains: the device check screen (route `engine-check`) and
 * the vector catalogue (S1a), and the component gallery (route `gallery`) with the components'
 * named states that only it and the tests import (S1b), and the sign-in check (route
 * `sign-in-check`) that answers the S2a spike's questions against real WorkOS (S2a).
 */
export const DEV_ONLY_MARKERS = [
  "Device check",
  "All vectors pass",
  "Tax vectors",
  "ewni.incomeTax.",
  "All formatting cases match",
  "Component gallery",
  "200% text",
  "Plain pressable",
  "Run the sign-in check",
  "Refresh token replaced on use",
] as const;

/**
 * Strings only the e2e fixture server and the `e2e` build profile carry (S2c): the address the
 * emulator uses to reach the fixture server, and its control route prefix. A production bundle
 * that contains either was built against the fixture server or imported it.
 */
export const FIXTURE_MARKERS = ["10.0.2.2:8787", "__fixture"] as const;

/** Where a secret-shaped string starts in a bundle's text, and the string itself. */
export interface SecretHit {
  readonly text: string;
  readonly index: number;
}

/** Every match of a global pattern. `matchAll` copies it, so its lastIndex never carries over. */
function byPattern(pattern: RegExp): (text: string) => Array<SecretHit> {
  return (text) => [...text.matchAll(pattern)].map((m) => ({ text: m[0], index: m.index }));
}

const TOKEN_RUN = /[A-Za-z0-9_-]+/g;
/** A JWT's second part, tried once where a run of token characters ends in a `.`. */
const JWT_PAYLOAD = /\.eyJ[A-Za-z0-9_-]{8}/y;

/**
 * JWT-shaped strings (`eyJ` + 8 token characters, `.`, `eyJ` + 8 more), with no boundary needed
 * before the first `eyJ`: Hermes packs its string table with no separator, so a JWT usually sits
 * glued to the token characters of the string before it (`scrollHeight` + JWT). One pass over the
 * runs of token characters: a run counts when a `.eyJ` payload follows it and its first `eyJ` has
 * at least 8 token characters after it (the first `eyJ` leaves the most). Each run is read once,
 * so the search is linear; a regex from every `eyJ` inside one long run was quadratic.
 */
function findJwts(text: string): Array<SecretHit> {
  const hits: Array<SecretHit> = [];
  for (const run of text.matchAll(TOKEN_RUN)) {
    JWT_PAYLOAD.lastIndex = run.index + run[0].length;
    if (!JWT_PAYLOAD.test(text)) {
      continue;
    }
    const header = run[0].indexOf("eyJ");
    if (header !== -1 && run[0].length - header - 3 >= 8) {
      hits.push({ text: run[0].slice(header), index: run.index + header });
    }
  }
  return hits;
}

/**
 * Secret-shaped strings no bundle may carry (E12 S18 security review): a WorkOS or Stripe style
 * secret key, a Flump MCP token, a JWT, a private key, and a local server URL with a port (the
 * bare word "localhost" in src/config.ts LOCAL_HOSTS is not one). Each search is linear (no
 * nested or overlapping quantifiers, no rescan of one long run; the test compares two input
 * sizes). A finding names the pattern, never the value, so CI logs stay clean.
 */
export const SECRET_PATTERNS: ReadonlyArray<{
  readonly name: string;
  readonly search: (text: string) => Array<SecretHit>;
}> = [
  { name: "secret key", search: byPattern(/sk_(live|test)_[A-Za-z0-9]{16,}/g) },
  { name: "Flump token", search: byPattern(/flp_[A-Za-z0-9_-]{16,}/g) },
  { name: "JWT", search: findJwts },
  { name: "private key", search: byPattern(/-----BEGIN [A-Z ]*PRIVATE KEY-----/g) },
  {
    name: "local URL with a port",
    search: byPattern(/http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+/g),
  },
];

/**
 * Local URLs the framework itself carries, never reached by a release build: React Native's and
 * Expo's dev server fallback (`getDevServer`, always with its trailing slash), and expo-router's
 * web origin fallback (`head/url.js`, a bare origin: a path after it is not this one). Checked
 * against the bundle exported on 7 December 2026.
 *
 * The bundle alone cannot tell expo-router's `http://localhost:3000` from our own API on the same
 * port (NestJS's default) inlined as a bare origin: Hermes keeps one copy of a repeated string.
 * So `checkExportEnv` fails the run when any `EXPO_PUBLIC_*` address the export inlined is plain
 * HTTP or a local host, and `checkBundle` requires the environment's API address in each bundle,
 * so the check cannot pass by reading an environment other than the export's. Accepted gaps:
 * - an export run in another shell, with an API address passed only on its command line, and the
 *   check run without it (CI runs both in one job, with no API address set);
 * - `$VAR` expansion inside a .env file, which `exportEnv` does not do (Expo's loader does);
 * - another local address on port 3000 or 8081 with the same shape as the fallbacks (a hard-coded
 *   one in our source, not from config), which the review of each change has to catch.
 */
export const FRAMEWORK_LOCAL_URLS: ReadonlyArray<{
  readonly url: string;
  readonly allowsNext: (next: string | undefined) => boolean;
}> = [
  { url: "http://localhost:8081", allowsNext: (next) => next === "/" },
  { url: "http://localhost:3000", allowsNext: (next) => next !== "/" },
];

function isFrameworkFallback(text: string, match: string, index: number): boolean {
  const next = text[index + match.length];
  return FRAMEWORK_LOCAL_URLS.some((f) => f.url === match && f.allowsNext(next));
}

/** A string every production bundle must contain (the tagline on the first screen). */
export const PRODUCTION_MARKER = "Finance without the fog";

export const PLATFORMS = ["ios", "android"] as const;

/** The `EXPO_PUBLIC_*` values an export inlined, by name (`exportEnv`). */
export type ExportEnv = Readonly<Record<string, string | undefined>>;

export interface BundleFinding {
  readonly file: string;
  readonly problem: string;
}

/** Check one bundle's bytes. Hermes bytecode keeps string literals as plain UTF-8 in its string table. */
export function checkBundle(
  file: string,
  bytes: Buffer,
  env: ExportEnv = {},
): Array<BundleFinding> {
  const text = bytes.toString("latin1");
  const findings: Array<BundleFinding> = DEV_ONLY_MARKERS.flatMap((m) =>
    text.includes(m) ? [{ file, problem: `contains development-only text "${m}"` }] : [],
  );
  for (const m of FIXTURE_MARKERS) {
    if (text.includes(m)) {
      findings.push({ file, problem: `contains e2e fixture text "${m}"` });
    }
  }
  for (const { name, search } of SECRET_PATTERNS) {
    const hit = search(text).some((m) => !isFrameworkFallback(text, m.text, m.index));
    if (hit) {
      findings.push({ file, problem: `contains a secret-shaped string (${name})` });
    }
  }
  if (!text.includes(PRODUCTION_MARKER)) {
    findings.push({ file, problem: `does not contain "${PRODUCTION_MARKER}"` });
  }
  // Expo inlines the raw value: `src/config.ts` trims it and takes the origin only at run time.
  const apiUrl = env.EXPO_PUBLIC_API_URL;
  if (apiUrl && !text.includes(apiUrl)) {
    findings.push({
      file,
      problem: "does not contain the EXPO_PUBLIC_API_URL of this environment (built with another?)",
    });
  }
  return findings;
}

/** Hosts a release build must never reach: `src/config.ts` LOCAL_HOSTS and Bonjour names. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "10.0.2.2"]);

function isPlainOrLocal(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }
  return (
    url.protocol === "http:" ||
    LOCAL_HOSTS.has(url.hostname) ||
    /^[a-z0-9-]+\.local$/i.test(url.hostname)
  );
}

/**
 * The export's inlined config: every `EXPO_PUBLIC_*` address must be HTTPS to a host that is not
 * local, as a release build's `src/config.ts` requires. A finding names the variable, never the
 * value.
 */
export function checkExportEnv(env: ExportEnv): Array<BundleFinding> {
  return Object.entries(env).flatMap(([key, value]) =>
    key.startsWith("EXPO_PUBLIC_") && value !== undefined && isPlainOrLocal(value)
      ? [{ file: "export environment", problem: `${key} is a plain HTTP or local address` }]
      : [],
  );
}

/** One .env file's `KEY=value` lines: `export`, quotes and a trailing ` # comment` allowed. */
function parseEnvFile(text: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m?.[1]) {
      continue;
    }
    const raw = (m[2] ?? "").trim();
    const quoted = raw.match(/^(["'])(.*)\1(?:\s+#.*)?$/);
    values.set(m[1], quoted ? (quoted[2] ?? "") : raw.replace(/\s+#.*$/, ""));
  }
  return values;
}

/**
 * The `EXPO_PUBLIC_*` values `expo export` (production mode) inlines from `appDir`: the shell's
 * own first, then `.env.production.local`, `.env.local`, `.env.production` and `.env`, the first
 * that sets a value winning, as Expo's loader does.
 */
export function exportEnv(appDir: string, processEnv: ExportEnv) {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(processEnv)) {
    if (key.startsWith("EXPO_PUBLIC_") && value !== undefined) {
      env[key] = value;
    }
  }
  for (const name of [".env.production.local", ".env.local", ".env.production", ".env"]) {
    const path = join(appDir, name);
    if (!existsSync(path)) {
      continue;
    }
    for (const [key, value] of parseEnvFile(readFileSync(path, "utf8"))) {
      if (key.startsWith("EXPO_PUBLIC_") && !(key in env)) {
        env[key] = value;
      }
    }
  }
  return env;
}

/**
 * Where one bundled source file was installed from, keyed by package: a Bun store directory, any
 * other `node_modules` folder, or a workspace package's top folder (so `src` and `dist` of the same
 * package count as two copies). Sources outside all three (the app itself, Metro's shims) give none.
 */
export function installOf(source: string): { name: string; install: string } | undefined {
  const bun = source.match(/node_modules\/\.bun\/([^/]+)\/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  if (bun?.[1] && bun[2]) {
    return { name: bun[2], install: `.bun/${bun[1]}` };
  }
  const plain = source.match(/^(.*node_modules\/((?:@[^/]+\/)?[^/]+))\//);
  if (plain?.[1] && plain[2]) {
    return { name: plain[2], install: plain[1] };
  }
  const workspace = source.match(/(?:^|\/)packages\/([^/]+)\/([^/]+)\//);
  if (workspace?.[1] && workspace[2]) {
    return {
      name: `workspace:${workspace[1]}`,
      install: `packages/${workspace[1]}/${workspace[2]}`,
    };
  }
  return undefined;
}

/** Packages that a source map lists from more than one install, with those installs. */
export function packagesBundledTwice(sources: ReadonlyArray<string>): Map<string, Array<string>> {
  const installs = new Map<string, Set<string>>();
  for (const source of sources) {
    const found = installOf(source);
    if (!found) {
      continue;
    }
    const dirs = installs.get(found.name) ?? new Set<string>();
    dirs.add(found.install);
    installs.set(found.name, dirs);
  }
  return new Map(
    [...installs].flatMap(([name, dirs]): Array<[string, Array<string>]> =>
      dirs.size > 1 ? [[name, [...dirs].sort()]] : [],
    ),
  );
}

/** Check one bundle's source map. A missing map, or one that lists no installed package, fails. */
export function checkSourceMap(file: string, mapText: string | undefined): Array<BundleFinding> {
  if (mapText === undefined) {
    return [{ file, problem: "has no source map next to it" }];
  }
  let sources: unknown;
  try {
    sources = (JSON.parse(mapText) as { sources?: unknown }).sources;
  } catch {
    return [{ file, problem: "has a source map that is not valid JSON" }];
  }
  if (!Array.isArray(sources) || !sources.some((s) => String(s).includes("node_modules/.bun/"))) {
    return [{ file, problem: "has a source map that lists no installed package" }];
  }
  return [...packagesBundledTwice(sources.map(String))].map(([name, dirs]) => ({
    file,
    problem: `bundles ${name} from more than one install: ${dirs.join(", ")}`,
  }));
}

export function findBundles(distDir: string): Array<{ platform: string; files: Array<string> }> {
  return PLATFORMS.map((platform) => {
    const dir = join(distDir, "_expo/static/js", platform);
    const files = existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => /\.(hbc|js)$/.test(f))
          .map((f) => join(dir, f))
      : [];
    return { platform, files };
  });
}

if (import.meta.main) {
  const distDir = resolve(process.argv[2] ?? "apps/mobile/dist");
  // `expo export --output-dir dist` runs in the app's folder, so its .env files sit beside dist.
  const env = exportEnv(resolve(distDir, ".."), process.env);
  const findings: Array<BundleFinding> = checkExportEnv(env);
  for (const { platform, files } of findBundles(distDir)) {
    if (files.length === 0) {
      findings.push({ file: platform, problem: "no bundle exported" });
    }
    for (const file of files) {
      findings.push(...checkBundle(file, readFileSync(file), env));
      const map = `${file}.map`;
      findings.push(
        ...checkSourceMap(file, existsSync(map) ? readFileSync(map, "utf8") : undefined),
      );
    }
  }
  for (const f of findings) {
    console.error(`FAIL ${f.file}: ${f.problem}`);
  }
  if (findings.length > 0) {
    process.exit(1);
  }
  console.log(
    "check-mobile-bundle: OK (no development-only code, no secrets, no local addresses in config, one copy of each package, iOS and Android)",
  );
}

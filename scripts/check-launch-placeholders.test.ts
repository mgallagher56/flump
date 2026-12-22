import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUSINESS_DETAILS } from "../packages/business-details/src/index";
import type { BusinessDetails } from "../packages/business-details/src/index";
import {
  businessDetailPatterns,
  isLaunchGuardActive,
  launchFailures,
  placeholderConfigFields,
  placeholderPatterns,
  scanDirectories,
  scanText,
} from "./lib/launch-placeholders";

const script = join(import.meta.dir, "check-launch-placeholders.ts");
let root: string;

function dirWith(name: string, files: Record<string, string>): string {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  for (const [f, c] of Object.entries(files)) {
    writeFileSync(join(dir, f), c);
  }
  return dir;
}
function run(args: Array<string>, env: Record<string, string> = {}) {
  const base: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && k !== "FLUMP_LAUNCH" && k !== "ALLOW_INDEXING") {
      base[k] = v;
    }
  }
  const r = Bun.spawnSync(["bun", script, ...args], { env: { ...base, ...env } });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "launch-ph-"));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("scanText", () => {
  test.each([
    ["PLACEHOLDER", 'x="[COMPANY NAME PLACEHOLDER]"'],
    ["example.invalid", "mailto:support@example.invalid"],
    ["£X/£Y price", "from £X per month"],
    ["£X/£Y price", "from £Y"],
    [String.raw`\u00a3X/\u00a3Y price`, String.raw`a="\u00a3X"`],
    ["unowned domain flump.app", "support@flump.app"],
    ["unowned domain flump.co.uk", "https://flump.co.uk/x"],
  ])("detects %s", (id, text) => {
    expect(scanText("a.js", text).map((h) => h.pattern)).toContain(id);
  });
  test("domain patterns need a left boundary", () => {
    expect(scanText("a.js", "myflump.app and my-flump.co.uk")).toEqual([]);
    expect(scanText("a.js", "https://flump.app/x")).toHaveLength(1);
  });
  test("is case-sensitive and ignores £X inside a word and plain prices", () => {
    expect(scanText("a.js", "placeholder text, £Xylophone, £10 a month")).toEqual([]);
  });
  test("allow-list suppresses by file and pattern only", () => {
    const allow = [{ file: /vendor\.js$/, pattern: "PLACEHOLDER", reason: "dep" }];
    expect(scanText("dist/vendor.js", "PLACEHOLDER", allow)).toEqual([]);
    expect(scanText("dist/app.js", "PLACEHOLDER", allow)).toHaveLength(1);
    expect(scanText("dist/vendor.js", "example.invalid", allow)).toHaveLength(1);
  });
});

describe("default allow-list", () => {
  test("allows the visualizer PLACEHOLDER constant in stats.html only", () => {
    expect(scanText("build/client/stats.html", 'const PLACEHOLDER = "*/**/file.js"')).toEqual([]);
    expect(scanText("build/client/stats.html", "support@flump.app")).toHaveLength(1);
    expect(scanText("build/client/assets/x.js", "PLACEHOLDER")).toHaveLength(1);
  });
});

describe("scanDirectories", () => {
  test("skips .map files and binary assets, and recurses", () => {
    const dir = dirWith("maps", {
      "a.js.map": "PLACEHOLDER",
      "inter.woff2": "..£Y..",
      "ok.js": "fine",
    });
    mkdirSync(join(dir, "sub"));
    writeFileSync(join(dir, "sub", "b.js"), "example.invalid");
    const hits = scanDirectories([dir]);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.file).toContain("sub/b.js");
  });
});

describe("CLI", () => {
  test("flag off is a no-op, even with placeholders and a missing dir", () => {
    const dir = dirWith("off", { "a.js": "PLACEHOLDER" });
    expect(run([dir]).code).toBe(0);
    expect(run([join(root, "nope")]).code).toBe(0);
  });
  test("flag on: a clean build passes, now every business detail is real", () => {
    const dir = dirWith("clean", { "a.js": `© 2026 ${BUSINESS_DETAILS.legalName.value}` });
    const r = run([dir], { FLUMP_LAUNCH: "true" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("clean");
  });
  test("ALLOW_INDEXING=true alone activates the guard and fails on placeholders", () => {
    const dir = dirWith("indexing", { "a.js": "PLACEHOLDER" });
    const r = run([dir], { ALLOW_INDEXING: "true" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("[PLACEHOLDER]");
    expect(run([dir], { ALLOW_INDEXING: "1" }).code).toBe(0);
  });
  test("flag on: hits exit 1 and list file and pattern", () => {
    const dir = dirWith("dirty", { "a.js": "price £X" });
    const r = run([dir], { FLUMP_LAUNCH: "true" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("a.js");
    expect(r.out).toContain("£X/£Y price");
  });
  test("only exactly 'true' enables it; --force enables it too", () => {
    const dir = dirWith("flag", { "a.js": "PLACEHOLDER" });
    expect(run([dir], { FLUMP_LAUNCH: "1" }).code).toBe(0);
    expect(run([dir, "--force"]).code).toBe(1);
  });
  test("empty dir exits 3 when active, no-op when the flag is off", () => {
    const dir = dirWith("empty", {});
    const onlyMap = dirWith("only-map", { "a.js.map": "x" });
    expect(run([dir], { FLUMP_LAUNCH: "true" }).code).toBe(3);
    expect(run([onlyMap], { FLUMP_LAUNCH: "true" }).code).toBe(3);
    expect(run([dir]).code).toBe(0);
  });
  test("missing dir exits 3 when active; no dir exits 2", () => {
    expect(run([join(root, "nope")], { FLUMP_LAUNCH: "true" }).code).toBe(3);
    expect(run([], { FLUMP_LAUNCH: "true" }).code).toBe(2);
  });
});

const realDetails = (): BusinessDetails => {
  const clone = structuredClone(BUSINESS_DETAILS);
  for (const key of Object.keys(clone) as Array<keyof BusinessDetails>) {
    clone[key].isPlaceholder = false;
  }
  return clone;
};

/** The details as they stood before the company was registered. */
const standInCompany = (): BusinessDetails => ({
  ...realDetails(),
  legalName: { value: "Stand-in Company Ltd", isPlaceholder: true },
  companyNumber: { value: "00000000", isPlaceholder: true },
  registeredOffice: { value: "Registered office address to be confirmed", isPlaceholder: true },
});

describe("business details guard", () => {
  test("reports every placeholder field and none once all are real", () => {
    expect(placeholderConfigFields(standInCompany()).map((f) => f.key)).toEqual([
      "legalName",
      "companyNumber",
      "registeredOffice",
    ]);
    // Every detail is real today (company registered 22 December 2026).
    expect(placeholderConfigFields()).toEqual([]);
    // A stand-in price is still caught.
    const standInPrice = realDetails();
    standInPrice.price.isPlaceholder = true;
    expect(placeholderConfigFields(standInPrice).map((f) => f.key)).toEqual(["price"]);
    expect(placeholderConfigFields(realDetails())).toEqual([]);
  });
  test("scans distinctive placeholder text, not the bare company number", () => {
    const patterns = businessDetailPatterns(standInCompany());
    expect(patterns.map((p) => p.id)).toEqual([
      "business detail: legalName",
      "business detail: registeredOffice",
    ]);
    expect(patterns[0]?.regex.test("© 2026 Stand-in Company Ltd")).toBe(true);
    // Bare price figures ("£4.99") are not distinctive either: the config check covers a stand-in price.
    const standInPrice = realDetails();
    standInPrice.price.isPlaceholder = true;
    expect(businessDetailPatterns(standInPrice)).toEqual([]);
    expect(businessDetailPatterns(realDetails())).toEqual([]);
  });
  test("a stand-in detail blocks the launch by the config alone, and by its text in the build", () => {
    const unset = placeholderConfigFields(standInCompany());
    expect(launchFailures([], unset).join("\n")).toContain(
      "3 business detail(s) are still placeholders: legalName, companyNumber, registeredOffice.",
    );
    const hits = scanText(
      "a.js",
      "© 2026 Stand-in Company Ltd",
      [],
      placeholderPatterns(standInCompany()),
    );
    expect(launchFailures(hits, []).join("\n")).toContain("[business detail: legalName]");
    expect(launchFailures([], [])).toEqual([]);
  });
  test("a launch environment is ALLOW_INDEXING or FLUMP_LAUNCH exactly true", () => {
    expect(isLaunchGuardActive({ ALLOW_INDEXING: "true" })).toBe(true);
    expect(isLaunchGuardActive({ FLUMP_LAUNCH: "true" })).toBe(true);
    expect(isLaunchGuardActive({})).toBe(false);
  });
});

// @vitest-environment node
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import * as persistence from "./persistence.js";
import * as presence from "./session-presence.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] as string).replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the session presence entry", () => {
  it("reaches only the storage driver, so the marketing header carries no engine code", () => {
    const files = [...reach(resolve(__dirname, "session-presence.ts"))].map((f) => basename(f));
    expect(files.sort()).toEqual(["session-presence.ts", "storage-driver.ts"]);
  });

  it("reads the cookie from the browser's own string, and takes no other for it", () => {
    expect(presence.isSessionInCookies("theme=dark; flump_has_session=1; a=b")).toBe(true);
    expect(presence.isSessionInCookies("flump_has_session=1")).toBe(true);
    for (const none of [
      "",
      "flump_has_session=0",
      "not_flump_has_session=1",
      "flump_has_session=%",
    ]) {
      expect(presence.isSessionInCookies(none)).toBe(false);
    }
  });

  it("is the same code the package root exports, not a copy", () => {
    expect(persistence.hasSessionPresenceCookie).toBe(presence.hasSessionPresenceCookie);
    expect(persistence.setSessionPresenceCookie).toBe(presence.setSessionPresenceCookie);
    expect(persistence.SESSION_PRESENCE_COOKIE).toBe(presence.SESSION_PRESENCE_COOKIE);
  });
});

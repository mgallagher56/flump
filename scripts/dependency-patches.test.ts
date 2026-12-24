import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { patchedDependencies } from "../package.json";

/**
 * Patched dependencies (package.json `patchedDependencies`, files in patches/). Once the installed
 * version moves on, Bun drops the patch and the install still passes, so the fix would be lost.
 *
 * @vitest/browser@5.1.2, two faults when a story page's WebSocket to the runner drops:
 * - A page whose first attempt dropped reconnected, but went on waiting for the first attempt and
 *   failed after 60 seconds ("Cannot connect to the server in 60 seconds"). This part is Vitest's
 *   own fix, copied from 5.2.0-beta.3 (https://github.com/vitest-dev/vitest/issues/10166).
 * - A page that lost its socket later reconnected too, but the calls it was waiting on were never
 *   answered, so its file never ended and the run stalled with no error. This part is ours: the
 *   page repeats its unanswered calls, the server runs each only once, and the log says "The
 *   connection of a tester page dropped". 5.2.0-beta.3 does not have it: on an upgrade, make this
 *   part again unless the new version answers calls across a reconnect.
 */
const root = resolve(import.meta.dir, "..");

describe("dependency patches", () => {
  test("each patch is for the version bun.lock installs", () => {
    const lock = readFileSync(resolve(root, "bun.lock"), "utf8");
    // If this fails after an upgrade: delete the patch if the new version has the fix, or
    // make it again for the new version (bun patch).
    const stale = Object.keys(patchedDependencies).filter(
      (spec) => !lock.includes(`: ["${spec}",`),
    );
    expect(stale).toEqual([]);
  });

  test("each patch file is listed, and each listed file exists", () => {
    const listed = Object.values(patchedDependencies);
    expect(listed.filter((file) => !existsSync(resolve(root, file)))).toEqual([]);
    expect(
      readdirSync(resolve(root, "patches"))
        .map((file) => `patches/${file}`)
        .sort(),
    ).toEqual(listed.sort());
  });
});

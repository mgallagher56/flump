// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const APP = join(import.meta.dirname, "../..");
/** Google's own token, sent from the browser to Google; and a header builder with no caller. */
const NOT_A_BACKEND_CALL = new Set(["features/tax/googleDrivePicker.ts", "utils/auth.server.ts"]);

describe("calls that carry a session's token", () => {
  const senders = globSync("**/*.{ts,tsx}", { cwd: APP })
    .filter((file) => !/\.(test|spec|stories)\./.test(file) && !NOT_A_BACKEND_CALL.has(file))
    .map((file) => ({ file, source: readFileSync(join(APP, file), "utf8") }))
    .filter(({ source }) => source.includes("Bearer ${") || source.includes("authHeader("));

  it("finds the ones there are", () => {
    expect(senders.map(({ file }) => file).sort()).toEqual([
      "features/settings/account.server.ts",
      "services/api-proxy.server.ts",
      "services/backend-client.server.ts",
    ]);
  });

  it.each(senders)("$file gives every one an example's own fetch", ({ source }) => {
    const sent = source.split("Bearer ${").length - 1;
    const guarded = source.split("fetchForSession(").length - 1;
    expect(guarded).toBe(sent);
  });
});

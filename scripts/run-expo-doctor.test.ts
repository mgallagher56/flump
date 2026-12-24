import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  DIRECTORY_EXCLUDES,
  DUPLICATE_CHECK,
  directoryExcludeProblems,
  duplicateVersions,
  failedChecks,
  failedCount,
  firstNewerRelease,
  judge,
  judgeSdkVersions,
  SDK_VERSION_CHECK,
  sdkMismatches,
} from "./run-expo-doctor";
import type { SdkAge } from "./run-expo-doctor";

// Shaped like expo-doctor 1.21.8's real output on apps/mobile (25 November 2026), trimmed.
const duplicates = (secondVersion: string) => `Running 20 checks on your project...
19/20 checks passed. 1 checks failed. Possible issues detected:

✖ ${DUPLICATE_CHECK}
Found duplicates for expo:
  ├─ expo@58.0.26 (at: node_modules/expo)
  │  └─ linked to: ../../node_modules/.bun/expo@58.0.26+a/node_modules/expo
  └─ expo@${secondVersion} (at: ../../node_modules/.bun/expo-router@58.0.32+b/node_modules/expo)
     └─ linked to a different installation
Found duplicates for expo-linking:
  ├─ expo-linking@58.0.17 (at: node_modules/expo-linking)
  └─ expo-linking@58.0.17 (at: ../../node_modules/.bun/expo-router@58.0.32+b/node_modules/expo-linking)
1 checks failed, indicating possible issues with the project.
`;

describe("expo-doctor output parsing", () => {
  test("finds the failed check names", () => {
    expect(failedChecks(duplicates("58.0.26"))).toEqual([DUPLICATE_CHECK]);
  });

  test("reads the versions under each duplicate, not the 'linked to' lines", () => {
    expect(Object.fromEntries(duplicateVersions(duplicates("58.0.26")))).toEqual({
      expo: ["58.0.26", "58.0.26"],
      "expo-linking": ["58.0.17", "58.0.17"],
    });
  });
});

describe("judge", () => {
  const otherCheck = "Check that packages match versions required by installed Expo SDK";

  test("a clean run passes", () => {
    expect(judge("20/20 checks passed.", 0)).toEqual({ ok: true, reasons: [] });
  });

  test("same-version duplicates from the isolated linker pass", () => {
    expect(judge(duplicates("58.0.26"), 1)).toEqual({ ok: true, reasons: [] });
  });

  test("a duplicate at a different version fails", () => {
    expect(judge(duplicates("58.0.25"), 1)).toEqual({
      ok: false,
      reasons: ["expo is installed at more than one version: 58.0.26, 58.0.25"],
    });
  });

  test("any other failed check fails", () => {
    const output = `19/20 checks passed. 1 checks failed. Possible issues detected:\n\u2716 ${otherCheck}\n`;
    expect(judge(output, 1)).toEqual({ ok: false, reasons: [`failed check: ${otherCheck}`] });
  });

  test("the duplicate check alongside another failed check fails", () => {
    const output = duplicates("58.0.26")
      .replace("19/20 checks passed. 1 checks failed.", "18/20 checks passed. 2 checks failed.")
      .replace(`\u2716 ${DUPLICATE_CHECK}`, `\u2716 ${otherCheck}\n\u2716 ${DUPLICATE_CHECK}`);
    expect(judge(output, 1)).toEqual({ ok: false, reasons: [`failed check: ${otherCheck}`] });
  });

  test("a summary that counts more failures than it names fails", () => {
    const output = duplicates("58.0.26").replace(
      "19/20 checks passed. 1 checks failed.",
      "18/20 checks passed. 2 checks failed.",
    );
    expect(judge(output, 1)).toEqual({
      ok: false,
      reasons: ["the summary says 2 check(s) failed but 1 could be read"],
    });
  });

  test("a duplicate entry in a format the parser does not know fails", () => {
    const output = duplicates("58.0.26").replace(
      "Found duplicates for expo-linking:",
      "Found duplicates for expo-font:\n  - expo-font 58.0.12\nFound duplicates for expo-linking:",
    );
    expect(judge(output, 1)).toEqual({
      ok: false,
      reasons: ["a duplicate entry could not be read"],
    });
  });

  test("unparseable output on a failing exit fails rather than passing silently", () => {
    expect(judge("Error: cannot read config", 1)).toEqual({
      ok: false,
      reasons: ["expo-doctor exited with 1; its summary could not be read"],
    });
  });

  test("a duplicate check that lists no package fails", () => {
    const output = `19/20 checks passed. 1 checks failed.\n\u2716 ${DUPLICATE_CHECK}\n`;
    expect(judge(output, 1)).toEqual({
      ok: false,
      reasons: ["duplicate check failed but listed no package"],
    });
  });

  test("failedCount reads the summary and rejects one that does not add up", () => {
    expect(failedCount("19/20 checks passed. 1 checks failed. Possible issues")).toBe(1);
    expect(failedCount("19/20 checks passed. 2 checks failed.")).toBeUndefined();
    expect(failedCount("no summary")).toBeUndefined();
  });

  test("an entry line in another format cannot hide a version split", () => {
    const output = duplicates("58.0.26").replace(
      "     \u2514\u2500 linked to a different installation",
      "     \u2514\u2500 linked to a different installation\n  \u2514\u2500 expo@58.0.25 (linked to ../x)",
    );
    expect(judge(output, 1)).toEqual({
      ok: false,
      reasons: ["a duplicate entry could not be read"],
    });
  });
});

// Shaped like expo-doctor 1.21.8's real output on CI run 45865530788 (26 November 2026, the day
// Expo 58.1.0 was published), trimmed to the SDK version check.
const sdkReport = (sections: string, total: number) => `Running 20 checks on your project...
19/20 checks passed. 1 checks failed. Possible issues detected:

\u2716 ${SDK_VERSION_CHECK}

${sections}
Changelogs:
- expo-crypto \u2192 https://github.com/expo/expo/blob/sdk-58/packages/expo-crypto/CHANGELOG.md
- expo-router \u2192 https://github.com/expo/expo/blob/sdk-58/packages/expo-router/CHANGELOG.md

${total} packages out of date.
Advice:
Use 'npx expo install --check' to review and upgrade your dependencies.
1 checks failed, indicating possible issues with the project.
`;
const MINOR = `\u26a0\ufe0f Minor version mismatches
package          expected  found
expo             ~58.1.0   58.0.26
`;
const PATCH = `\ud83d\udd27 Patch version mismatches
package          expected  found
expo-crypto      ~58.0.9   58.0.8
expo-router      ~58.0.33  58.0.32
`;
const fresh = sdkReport(`${MINOR}\n${PATCH}`, 3);
const NOW = new Date("2026-11-26T17:30:00Z");
const RELEASED = new Date("2026-11-26T16:26:37.609Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const since = (
  dates: Record<string, Date | null> = {},
  now = NOW,
  failWhenOverdue = true,
): SdkAge => ({
  behindSince: new Map(
    Object.entries({ expo: RELEASED, "expo-crypto": RELEASED, "expo-router": RELEASED, ...dates }),
  ),
  now,
  failWhenOverdue,
});
const overdueDay = new Date(RELEASED.getTime() + 14 * DAY_MS);

const both = (second: string) =>
  duplicates(second)
    .replace("19/20 checks passed. 1 checks failed.", "18/20 checks passed. 2 checks failed.")
    .replace(
      "1 checks failed, indicating",
      `\u2716 ${SDK_VERSION_CHECK}\n\n${MINOR}\n1 packages out of date.\n2 checks failed, indicating`,
    );

describe("the SDK version check", () => {
  test("reads the minor and patch rows", () => {
    expect(sdkMismatches(fresh)).toEqual({
      mismatches: [
        { name: "expo", recommended: "58.1.0", installed: "58.0.26" },
        { name: "expo-crypto", recommended: "58.0.9", installed: "58.0.8" },
        { name: "expo-router", recommended: "58.0.33", installed: "58.0.32" },
      ],
    });
  });

  test("a pull request passes on any date, with a warning for each version behind", () => {
    for (const days of [0, 7, 14, 400]) {
      const now = new Date(RELEASED.getTime() + days * DAY_MS);
      const verdict = judge(fresh, 1, since({}, now, false));
      expect(verdict.ok).toBe(true);
      expect(verdict.reasons).toEqual([]);
      expect(verdict.warnings).toHaveLength(3);
      expect(verdict.warnings?.[0]).toStartWith(
        "expo 58.0.26 is behind the 58.1.0 the SDK recommends, since 2026-11-26",
      );
    }
  });

  test("the weekly run fails 14 days after the first newer release, and not a moment before", () => {
    const justBefore = new Date(overdueDay.getTime() - 1);
    const early = judge(fresh, 1, since({}, justBefore));
    expect(early.ok).toBe(true);
    expect(early.warnings).toContain(
      "expo 58.0.26 is behind the 58.1.0 the SDK recommends, since 2026-11-26; overdue on 2026-12-10",
    );
    const late = judge(fresh, 1, since({}, overdueDay));
    expect(late.ok).toBe(false);
    expect(late.reasons).toHaveLength(3);
    expect(late.reasons[0]).toContain("approve theirs on the Dependency Dashboard first");
  });

  test("the weekly run names only the overdue package and still warns about the others", () => {
    const verdict = judge(fresh, 1, since({ "expo-crypto": new Date("2026-11-10T00:00:00Z") }));
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons).toEqual([
      expect.stringContaining("expo-crypto 58.0.8 is behind the 58.0.9"),
    ]);
    expect(verdict.warnings).toHaveLength(2);
  });

  test("a date npm did not give fails the weekly run and only warns on a pull request", () => {
    const reason =
      "expo-router 58.0.32 is behind the 58.0.33 the SDK recommends; npm did not say since when";
    expect(judge(fresh, 1, since({ "expo-router": null })).reasons).toEqual([reason]);
    const onPullRequest = judge(fresh, 1, since({ "expo-router": null }, NOW, false));
    expect(onPullRequest.ok).toBe(true);
    expect(onPullRequest.warnings).toContain(reason);
  });

  test("a newer release does not restart the clock, and canaries do not start it", () => {
    const expo = { name: "expo", recommended: "58.1.5", installed: "58.1.2" };
    const time = {
      modified: "2026-12-22T23:43:22.394Z",
      "58.1.2": "2026-12-08T23:56:01.888Z",
      "58.1.3-canary-20261209": "2026-12-09T00:00:00.000Z",
      "58.1.3": "2026-12-12T00:46:12.971Z",
      "59.0.1": "2026-12-12T04:32:02.585Z",
      "58.1.5": "2026-12-22T20:03:18.003Z",
    };
    expect(firstNewerRelease(expo, time)).toEqual(new Date("2026-12-12T00:46:12.971Z"));
    expect(firstNewerRelease({ ...expo, recommended: "58.1.6" }, time)).toBeNull();
    expect(firstNewerRelease({ ...expo, recommended: "58.1.3" }, { "58.1.3": "soon" })).toBeNull();
  });

  test("a fresh minor alongside a major mismatch fails", () => {
    const major = `\u2757 Major version mismatches
package          expected  found
react-native     ~0.89.0   0.88.2
`;
    const output = sdkReport(`${major}\n${MINOR}`, 2);
    expect(judge(output, 1, since({}, NOW, false))).toEqual({
      ok: false,
      reasons: ["expo-doctor reports major version mismatches"],
    });
  });

  test("a prerelease mismatch fails", () => {
    const other = `\u27bf Other/prerelease mismatches
package          expected  found
expo             ~58.1.0   58.1.0-canary
`;
    expect(judgeSdkVersions(sdkReport(other, 1), since({}, NOW, false))).toEqual({
      ok: false,
      reasons: ["expo-doctor reports other/prerelease mismatches"],
    });
  });

  test("an installed version newer than the recommendation fails", () => {
    const output = sdkReport(MINOR.replace("~58.1.0   58.0.26", "~58.0.20  58.1.0"), 1);
    expect(judgeSdkVersions(output, since({}, NOW, false))).toEqual({
      ok: false,
      reasons: ["expo 58.1.0 is newer than the SDK recommends (58.0.20)"],
    });
  });

  test("a table that does not add up to its total, or a row it cannot read, fails", () => {
    expect(
      judgeSdkVersions(sdkReport(`${MINOR}\n${PATCH}`, 4), since({}, NOW, false)).reasons,
    ).toEqual(["the SDK version check's rows do not add up to its total"]);
    const odd = sdkReport(MINOR.replace("~58.1.0", ">=58.1.0"), 1);
    expect(judgeSdkVersions(odd, since({}, NOW, false)).ok).toBe(false);
  });

  test("without release dates the SDK check fails like any other", () => {
    expect(judge(fresh, 1)).toEqual({ ok: false, reasons: [`failed check: ${SDK_VERSION_CHECK}`] });
  });

  test("a fresh release beside same-version duplicates passes; beside a version split it fails", () => {
    expect(judge(both("58.0.26"), 1, since()).ok).toBe(true);
    expect(judge(both("58.0.25"), 1, since())).toEqual({
      ok: false,
      reasons: ["expo is installed at more than one version: 58.0.26, 58.0.25"],
      warnings: [
        "expo 58.0.26 is behind the 58.1.0 the SDK recommends, since 2026-11-26; overdue on 2026-12-10",
      ],
    });
  });
});

const pkg = (router: string, exclude: unknown, extra: Record<string, unknown> = {}) => ({
  dependencies: { "expo-router": router },
  expo: { doctor: { reactNativeDirectoryCheck: { exclude, ...extra } } },
});

describe("the React Native Directory check's one skipped package", () => {
  const MASKED = "@react-native-masked-view/masked-view";

  test("allows masked-view alone while expo-router still depends on it", () => {
    expect(DIRECTORY_EXCLUDES).toEqual([MASKED]);
    expect(directoryExcludeProblems(pkg("58.0.32", [MASKED]))).toEqual([]);
    expect(directoryExcludeProblems(pkg("~58.0.32", [MASKED]))).toEqual([]);
  });

  test("allows no exclusion at all, at any expo-router", () => {
    expect(directoryExcludeProblems({ dependencies: { "expo-router": "58.0.40" } })).toEqual([]);
    expect(directoryExcludeProblems(pkg("58.0.40", []))).toEqual([]);
  });

  test("fails once expo-router is 58.0.33 or later and the exclusion is still there", () => {
    // 58.0.33 is the first release without masked-view (npm, 26 November 2026): the edge itself.
    expect(directoryExcludeProblems(pkg("58.0.33", [MASKED]))).toEqual([
      "expo-router 58.0.33 no longer depends on masked-view: remove it from expo.doctor.reactNativeDirectoryCheck.exclude",
    ]);
    expect(directoryExcludeProblems(pkg("^58.1.0", [MASKED]))).toHaveLength(1);
  });

  test("fails on any other package, a regular expression, or switching the check off", () => {
    expect(directoryExcludeProblems(pkg("58.0.32", [MASKED, "expo-modules-core"]))).toEqual([
      "the directory check skips packages with no sign-off: expo-modules-core",
    ]);
    expect(directoryExcludeProblems(pkg("58.0.32", ["/.*/"]))).toEqual([
      "the directory check skips packages with no sign-off: /.*/",
    ]);
    expect(directoryExcludeProblems(pkg("58.0.32", [], { enabled: false }))).toEqual([
      "expo.doctor.reactNativeDirectoryCheck.enabled must not be set",
    ]);
  });

  test("fails on a single string in place of a list, and on a setting that is not an object", () => {
    expect(directoryExcludeProblems(pkg("58.0.32", "/.*/"))).toEqual([
      "the directory check skips packages with no sign-off: /.*/",
    ]);
    expect(
      directoryExcludeProblems({ expo: { doctor: { reactNativeDirectoryCheck: false } } }),
    ).toEqual(["expo.doctor.reactNativeDirectoryCheck must be an object"]);
  });

  test("fails closed when expo-router's version is a range, tag or prerelease", () => {
    for (const spec of [">=58.0.33", "latest", "workspace:*", "58.1.0-canary.1"]) {
      expect(directoryExcludeProblems(pkg(spec, [MASKED]))).toEqual([
        `expo-router's version (${spec}) cannot be read, so the masked-view exclusion cannot be checked`,
      ]);
    }
    expect(directoryExcludeProblems({ expo: pkg("58.0.32", [MASKED]).expo })).toHaveLength(1);
  });

  test("fails when the environment switches the check", () => {
    expect(
      directoryExcludeProblems(pkg("58.0.32", [MASKED]), {
        EXPO_DOCTOR_ENABLE_DIRECTORY_CHECK: "false",
      }),
    ).toEqual(["EXPO_DOCTOR_ENABLE_DIRECTORY_CHECK must not be set: it overrides the check"]);
  });

  test("apps/mobile/package.json passes as it stands", () => {
    const real = JSON.parse(
      readFileSync(resolve(import.meta.dir, "../apps/mobile/package.json"), "utf8"),
    ) as unknown;
    expect(directoryExcludeProblems(real)).toEqual([]);
  });
});

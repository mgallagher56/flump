/**
 * Proves from the `expo prebuild` output that Android backup is off, and that device transfer, which
 * some phones do from Android 12 even when it is off, leaves out the
 * secure store, where the app keeps the refresh token (E12 S2a, storage design condition), and
 * expo-widgets' preferences, where what a home screen widget shows is kept unsealed:
 *
 *   bun scripts/check-android-backup.ts apps/mobile/android
 *
 * Passes when the app's manifest turns backup off and names both rule files, and each one
 * excludes both shared preferences files (Android adds ".xml" to a sharedpref path) in every
 * section that includes shared preferences. The rule files are looked up in the app's resources,
 * then in expo-secure-store's, which Gradle merges into the app.
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

export interface BackupFinding {
  readonly problem: string;
}

const attr = (manifest: string, name: string): string | undefined => {
  const application = manifest.match(/<application\b[^>]*>/s)?.[0] ?? "";
  return application.match(new RegExp(`android:${name}="([^"]*)"`))?.[1];
};

/** The shared preferences no backup may carry (`BACKUP_EXCLUDED_PREFERENCES` in app.config.ts). */
const EXCLUDED = ["SecureStore", "expo.modules.widgets"] as const;

/** The shared preferences files a section leaves out, by name without Android's ".xml". */
const excludedIn = (body: string): ReadonlySet<string> =>
  new Set(
    [...body.matchAll(/<exclude\s+domain="sharedpref"\s+path="([^"]*)"\s*\/>/g)].map(([, path]) =>
      (path ?? "").replace(/\.xml$/, ""),
    ),
  );

/** Each section that backs up shared preferences must exclude every one of `EXCLUDED`. */
export function rulesExcludePrivatePreferences(
  xml: string,
  sections: ReadonlyArray<string>,
): Array<string> {
  const problems: Array<string> = [];
  for (const section of sections) {
    const body = xml.match(new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)</${section}>`))?.[1];
    if (body === undefined) {
      problems.push(`<${section}> is missing, so its default backs up everything`);
      continue;
    }
    const excluded = excludedIn(body);
    for (const name of EXCLUDED) {
      if (!excluded.has(name)) {
        problems.push(`<${section}> does not exclude the ${name} shared preferences`);
      }
    }
  }
  return problems;
}

export function checkBackup(
  manifest: string,
  readRule: (name: string) => string | undefined,
): Array<BackupFinding> {
  const findings: Array<BackupFinding> = [];
  if (attr(manifest, "allowBackup") !== "false") {
    findings.push({ problem: "the manifest does not turn backup off (android:allowBackup)" });
  }
  const pairs = [
    ["fullBackupContent", ["full-backup-content"]],
    ["dataExtractionRules", ["cloud-backup", "device-transfer"]],
  ] as const;
  for (const [name, sections] of pairs) {
    const ref = attr(manifest, name);
    const file = ref?.match(/^@xml\/([\w]+)$/)?.[1];
    if (!file) {
      findings.push({
        problem: `the manifest has no android:${name}, so a copy holds everything`,
      });
      continue;
    }
    const xml = readRule(file);
    if (xml === undefined) {
      findings.push({ problem: `${file}.xml was not found` });
      continue;
    }
    for (const problem of rulesExcludePrivatePreferences(xml, sections)) {
      findings.push({ problem: `${file}.xml: ${problem}` });
    }
  }
  return findings;
}

if (import.meta.main) {
  const androidDir = resolve(process.argv[2] ?? "apps/mobile/android");
  const manifestPath = join(androidDir, "app/src/main/AndroidManifest.xml");
  if (!existsSync(manifestPath)) {
    console.error(`check-android-backup: no manifest at ${manifestPath}; run expo prebuild first`);
    process.exit(1);
  }
  const appRequire = createRequire(join(androidDir, "..", "package.json"));
  const libraryRes = join(
    dirname(appRequire.resolve("expo-secure-store/package.json")),
    "android/src/main/res/xml",
  );
  const readRule = (name: string) => {
    for (const dir of [join(androidDir, "app/src/main/res/xml"), libraryRes]) {
      const path = join(dir, `${name}.xml`);
      if (existsSync(path)) {
        return readFileSync(path, "utf8");
      }
    }
    return;
  };
  const findings = checkBackup(readFileSync(manifestPath, "utf8"), readRule);
  if (findings.length > 0) {
    for (const f of findings) {
      console.error(`check-android-backup: ${f.problem}`);
    }
    process.exit(1);
  }
  console.log(
    "check-android-backup: OK (backup is off, and device transfer leaves out the secure store and the widget)",
  );
}

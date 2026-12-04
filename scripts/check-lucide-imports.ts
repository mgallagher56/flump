// G16 (W6): apps/web and packages/ui import only the direction glyphs from lucide-react; every
// other glyph comes from @flump/icons. See scripts/lib/lucide-imports.ts.
import { lucideImportViolations } from "./lib/lucide-imports";
import { collectFiles, readSource, repoRoot } from "./lib/scan";

export const LUCIDE_SCAN_DIRS = ["apps/web/app", "packages/ui/src"];

/**
 * Files allowed to import more from lucide-react, each with its reason. Guard: changing this list
 * needs sign-off (AGENTS.md section 15).
 */
export const LUCIDE_ALLOWED_FILES = {
  // Pins the app's hand-ported shapes (apps/mobile iconShapes.ts) to lucide's until M3 replaces
  // them with @flump/icons/native.
  "apps/web/app/components/navigation/mobileNavParity.test.tsx": "mobile shapes until M3",
} as const satisfies Readonly<Record<string, string>>;

export function lucideFailures(root = repoRoot): Array<string> {
  const failures: Array<string> = [];
  for (const file of collectFiles(root, LUCIDE_SCAN_DIRS)) {
    if (!/\.(m?[jt]sx?)$/.test(file) || file in LUCIDE_ALLOWED_FILES) {
      continue;
    }
    for (const name of lucideImportViolations(readSource(root, file))) {
      failures.push(`${file}: ${name}`);
    }
  }
  return failures;
}

if (import.meta.main) {
  const failures = lucideFailures();
  for (const f of failures) {
    console.error(`FAIL ${f} is not a direction glyph: import it from @flump/icons/web (G16, W6)`);
  }
  if (failures.length) {
    process.exit(1);
  }
  console.log("check-lucide-imports: OK");
}

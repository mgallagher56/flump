import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";
import oxlintrc from "./.oxlintrc.json" with { type: "json" };
import { COUNTED_ROOTS } from "./scripts/lib/explicit-any";
import { RATCHET_ENV, ratchetOverride } from "./scripts/lib/lint-ratchet";
import { typedOxlintrc } from "./scripts/lib/oxlintrc";

// `FLUMP_LINT_RATCHET=1` is set only by the ratchet checks (scripts/check-lint-ratchet.ts and
// scripts/backend-laws/check-explicit-any.ts): it leaves the ratcheted rules on so they can count.
const ratchet = process.env[RATCHET_ENV] === "1";
const lint = typedOxlintrc(oxlintrc);

// Vite+ (Vite+ migration, 3 Dec 2026): Oxfmt formats, Oxlint lints, Turbo still runs the tasks.
// The lint rules live in .oxlintrc.json (the Biome rule table in docs/audit/plans maps each one).
export default defineConfig({
  fmt: {
    // The options closest to the Biome style the repo had (line width 100, double quotes,
    // trailing commas): Markdown code blocks, HTML, TOML and package.json key order stay as they
    // were, because Biome never formatted them.
    printWidth: 100,
    sortPackageJson: false,
    embeddedLanguageFormatting: "off",
    // Biome's organizeImports, as close as Oxfmt allows: one block, never sorted across a blank
    // line or a comment, so a file's header comment stays above its imports.
    sortImports: { newlinesBetween: false, partitionByNewline: true, partitionByComment: true },
    ignorePatterns: [
      "**/dist/**",
      "**/coverage/**",
      "**/.turbo/**",
      "**/.next/**",
      "**/build/**",
      "**/styled-system/**",
      "**/CHANGELOG.md",
      "docs/audit/**",
      "**/*.html",
      "**/*.toml",
      ".claude/settings.local.json",
    ],
    // Tables that many PRs add a row to. Lined-up columns re-pad every row when one cell grows, so
    // two PRs on different rows clash. With "never", Oxfmt leaves a table that is wider than the
    // line width unpadded, and a changed cell changes only its own row.
    overrides: [
      {
        files: [
          "docs/agents/rule-table.md",
          "docs/legal/data-map.md",
          "docs/legal/legal-pages-review.md",
          "docs/legal/ropa.md",
          "docs/ux/STYLE-GUIDE.md",
        ],
        options: { proseWrap: "never" },
      },
    ],
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    // Templates for other places, which cannot be linted or type-checked where they sit
    // (coordinator signatures, 3 Dec 2026): the new-component skill's placeholders (`__Name__`),
    // whose imports resolve only once copied into a package (R3).
    ignorePatterns: [...cloudflare.ignorePatterns, ".claude/skills/new-component/templates/**"],
    ...lint,
    overrides: [
      ...lint.overrides,
      ratchetOverride(ratchet),
      // Explicit any is counted by its own ratchet in the backend and its packages, tests included.
      ...(ratchet
        ? [
            {
              files: COUNTED_ROOTS.map((root) => `${root}**`),
              rules: { "typescript/no-explicit-any": "error" as const },
            },
          ]
        : []),
    ],
    // Type errors fail the lint as well (owner request, 3 Dec 2026).
    options: { typeAware: true, typeCheck: true },
  },
});

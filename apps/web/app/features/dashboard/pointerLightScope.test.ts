// @vitest-environment node

import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const ROOT = new URL("../../../../..", import.meta.url).pathname;

function walk(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "styled-system" || entry.name === "dist") {
      continue;
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else if (
      [".ts", ".tsx", ".css"].includes(extname(entry.name)) &&
      !entry.name.includes(".test.")
    ) {
      out.push(full);
    }
  }
  return out;
}

describe("pointerLightScope (G14)", () => {
  const webFiles = walk(join(ROOT, "apps/web/app"));
  const uiFiles = walk(join(ROOT, "packages/ui/src"));
  const all = [...webFiles, ...uiFiles].map((file) => ({
    file: relative(ROOT, file),
    content: readFileSync(file, "utf8"),
  }));

  it("attaches usePointerLight and data-pointer-light only to WidgetCard and CheckInRow", () => {
    const hookUsers = all
      .filter(
        ({ file, content }) =>
          content.includes("usePointerLight") && !file.startsWith("packages/ui/src/hooks/"),
      )
      .map(({ file }) => file);

    expect(hookUsers.filter((f) => !f.endsWith("packages/ui/src/index.tsx"))).toEqual([
      "apps/web/app/features/dashboard/components/CheckInRow/CheckInRow.tsx",
      "apps/web/app/features/dashboard/components/WidgetCard/WidgetCard.tsx",
    ]);

    const attrUsers = all
      .filter(({ content }) => content.includes("data-pointer-light"))
      .map(({ file }) => file);

    expect(attrUsers).toEqual([
      "apps/web/app/features/dashboard/components/CheckInRow/CheckInRow.tsx",
      "apps/web/app/features/dashboard/components/WidgetCard/WidgetCard.tsx",
    ]);

    const styleUsers = all
      .filter(({ content }) => /\bgradients-pointer-light\b|\bpointerLight\b/.test(content))
      .map(({ file }) => file);

    expect(styleUsers).toEqual([
      "apps/web/app/features/dashboard/components/CheckInRow/CheckInRow.styles.ts",
      "apps/web/app/features/dashboard/components/WidgetCard/WidgetCard.styles.ts",
    ]);
  });
});

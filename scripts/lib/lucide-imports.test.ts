import { describe, expect, test } from "bun:test";
import { lucideFailures } from "../check-lucide-imports";
import { DIRECTION_GLYPHS, lucideImportViolations } from "./lucide-imports";

describe("lucideImportViolations (G16)", () => {
  test("allows the twelve direction glyphs under lucide's names for them", () => {
    expect(DIRECTION_GLYPHS).toHaveLength(12);
    const source = `import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown, ChevronLeft,
  ChevronRight, ChevronUp, ExternalLink, Minus, X as Close, ChevronDownIcon, LucideX,
} from "lucide-react";`;
    expect(lucideImportViolations(source)).toEqual([]);
  });

  test("names each other glyph or type, in value and type imports", () => {
    const source = [
      `import { House, ChevronDown, Trash2 as Bin } from "lucide-react";`,
      `import type { LucideIcon } from "lucide-react";`,
      `import { type LucideProps, X } from 'lucide-react';`,
      `export { Plus } from "lucide-react";`,
    ].join("\n");
    expect(lucideImportViolations(source)).toEqual([
      "House",
      "Trash2",
      "LucideIcon",
      "LucideProps",
      "Plus",
    ]);
  });

  test("catches the forms that can reach any glyph", () => {
    const source = [
      `import * as lucide from "lucide-react";`,
      `import Lucide from "lucide-react";`,
      `export * from "lucide-react";`,
      `const m = await import("lucide-react");`,
      `import { House } from "lucide-react/dist/esm/icons/house";`,
    ].join("\n");
    expect(lucideImportViolations(source)).toEqual([
      "House",
      "* as lucide",
      "Lucide",
      "*",
      'import("lucide-react")',
    ]);
  });

  test("ignores comments and other packages", () => {
    const source = [
      `// import { House } from "lucide-react";`,
      `/** e.g. \`import { House } from "lucide-react"\` */`,
      `import { House } from "@flump/icons/web";`,
    ].join("\n");
    expect(lucideImportViolations(source)).toEqual([]);
  });
});

describe("check-lucide-imports", () => {
  test("apps/web and packages/ui import only direction glyphs from lucide-react", () => {
    expect(lucideFailures()).toEqual([]);
  });
});

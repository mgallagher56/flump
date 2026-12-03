import { describe, expect, test } from "bun:test";
import { rewriteImports } from "./vite-plus-imports";

describe("Vite+ import rewrite", () => {
  test("moves Vitest imports to vite-plus/test in any source file", () => {
    const source = [
      'import { describe, expect, it, vi } from "vitest";',
      "import type { Mock } from 'vitest';",
      'const real = await vi.importActual("vitest");',
      'vi.mock("vitest");',
      '/// <reference types="vitest/globals" />',
      'const { userEvent } = await import("vitest/browser");',
      'import { playwright } from "@vitest/browser-playwright";',
      '/// <reference types="vite/client" />',
    ].join("\n");
    expect(rewriteImports(source, "a.test.ts")).toBe(
      [
        'import { describe, expect, it, vi } from "vite-plus/test";',
        "import type { Mock } from 'vite-plus/test';",
        'const real = await vi.importActual("vite-plus/test");',
        'vi.mock("vite-plus/test");',
        '/// <reference types="vite-plus/test/globals" />',
        'const { userEvent } = await import("vite-plus/test/browser");',
        'import { playwright } from "vite-plus/test/browser-playwright";',
        '/// <reference types="vite-plus/client" />',
      ].join("\n"),
    );
  });

  test("rewrites vite and vitest/config only in config entry files", () => {
    const source = 'import { defineConfig } from "vite";\nimport { x } from "vitest/config";\n';
    expect(rewriteImports(source, "vite.config.ts")).toBe(
      'import { defineConfig } from "vite-plus";\nimport { x } from "vite-plus";\n',
    );
    expect(rewriteImports(source, "vitest.stryker.config.mts")).toContain('from "vite-plus"');
    expect(rewriteImports(source, "plugin.ts")).toBe(source);
  });

  test("leaves look-alikes, module declarations and other packages alone", () => {
    const source = [
      'import { x } from "vitest-sonar-reporter";',
      'import { y } from "@vitest/coverage-v8";',
      'declare module "vitest" {}',
      'const name = "vitest";',
    ].join("\n");
    expect(rewriteImports(source, "a.ts")).toBe(source);
  });

  test("is idempotent", () => {
    const once = rewriteImports('import { it } from "vitest";\n', "a.test.ts");
    expect(rewriteImports(once, "a.test.ts")).toBe(once);
  });
});

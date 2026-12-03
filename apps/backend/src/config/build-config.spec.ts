import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { arrayField, hasField, objectField, stringField } from "../../test/support/parse-body";

const backendRoot = resolve(__dirname, "../..");

/** tsconfig files are JSONC: drop whole-line comments before JSON.parse. */
function readJsonc(file: string): object {
  const text = readFileSync(resolve(backendRoot, file), "utf8");
  return objectField({ file: JSON.parse(text.replaceAll(/^\s*\/\/.*$/gm, "")) }, "file");
}

// Static guard: after `bun run build` in apps/backend, `find dist -path '*testing*'` must be empty.
describe("production build config", () => {
  it("builds with tsconfig.build.json", () => {
    const pkg = readJsonc("package.json");
    expect(stringField(objectField(pkg, "scripts"), "build")).toContain("-p tsconfig.build.json");
  });

  it("excludes test-support code and specs from the emit", () => {
    const config = readJsonc("tsconfig.build.json");
    expect(stringField(config, "extends")).toBe("./tsconfig.json");
    expect(arrayField(config, "exclude")).toContain("src/**/testing/**");
    expect(arrayField(config, "exclude")).toContain("src/**/*.spec.ts");
  });

  it("keeps type-checking configs broad enough to cover the testing helpers", () => {
    const base = readJsonc("tsconfig.json");
    expect(hasField(base, "exclude") ? arrayField(base, "exclude") : []).not.toContain(
      "src/**/testing/**",
    );
  });
});

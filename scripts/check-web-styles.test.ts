import { describe, expect, it } from "bun:test";
import {
  missingTokens,
  renderedModules,
  tokenLayer,
  tokenVariables,
  unstyledModules,
} from "./check-web-styles";

const tokens = new Set(["--colors-primary", "--colors-chart-debt", "--spacing-0.5", "--radii-sm"]);
const css = (layer: string, rest = "") => `@layer tokens{:where(:root){${layer}}}${rest}`;

const stats = (rendered: number) =>
  `<script>\nconst data = ${JSON.stringify({
    nodeParts: { p1: { renderedLength: rendered } },
    nodeMetas: {
      m1: { id: "/repo/packages/ui/src/patterns/Card/Card.tsx?x", moduleParts: { "a.js": "p1" } },
    },
  })};\n</script>`;

describe("tokenVariables", () => {
  it("names each token's CSS variable, without the escapes", () => {
    const source = 'const tokens = {"spacing.0.5":"0.125rem","colors.primary":"#000"}';
    const names = tokenVariables(source, (path) =>
      path === "spacing.0.5" ? String.raw`var(--spacing-0\.5)` : "var(--colors-primary)",
    );
    expect([...names]).toEqual(["--spacing-0.5", "--colors-primary"]);
  });
});

describe("tokenLayer", () => {
  it("stops where the layer closes", () => {
    expect(
      tokenLayer("@layer base{a{}}@layer tokens{:root{--a:1}@media x{b{--b:2}}}c{--c:3}"),
    ).toBe("@layer tokens{:root{--a:1}@media x{b{--b:2}}");
    expect(tokenLayer("a{}")).toBe("");
  });
});

describe("missingTokens", () => {
  it("passes when every token used has a value, and leaves unused ones alone", () => {
    expect(
      missingTokens(tokens, {
        css: css(
          String.raw`--colors-primary:#000;--spacing-0\.5:2px;`,
          "a{color:var(--colors-primary)}",
        ),
        js: 'x="var(--spacing-0.5)"',
      }),
    ).toEqual([]);
  });

  it("finds one a stylesheet uses, a fallback or not", () => {
    expect(
      missingTokens(tokens, { css: css("--a:1;", "a{color:var(--colors-primary, #000)}"), js: "" }),
    ).toEqual(["--colors-primary"]);
  });

  it("finds one a script names, and all that a name put together as it runs could be", () => {
    expect(missingTokens(tokens, { css: css("--a:1;"), js: 'c="var(--radii-sm)"' })).toEqual([
      "--radii-sm",
    ]);
    expect(
      missingTokens(tokens, { css: css("--a:1;"), js: "`var(--colors-chart-$" + "{r})`" }),
    ).toEqual(["--colors-chart-debt"]);
    expect(
      missingTokens(tokens, { css: css("--a:1;"), js: '"var(--colors-chart-" + r + ")"' }),
    ).toEqual(["--colors-chart-debt"]);
  });

  it("does not take a value given only outside the token layer, as forced colours do", () => {
    const outside = "@media (forced-colors:active){:root{--colors-primary:CanvasText}}";
    expect(
      missingTokens(tokens, {
        css: css("--a:1;", `${outside}a{color:var(--colors-primary)}`),
        js: "",
      }),
    ).toEqual(["--colors-primary"]);
  });
});

describe("modules whose styles are left out", () => {
  it("finds one a build renders, and not one it drops", () => {
    expect(unstyledModules(renderedModules(stats(12)), ["patterns/{Card,Other}/**"])).toEqual([
      "packages/ui/src/patterns/Card/Card.tsx",
    ]);
    expect(unstyledModules(renderedModules(stats(0)), ["patterns/Card/**"])).toEqual([]);
    expect(unstyledModules(renderedModules(stats(12)), ["patterns/Other/**"])).toEqual([]);
  });

  it("says so when the module list cannot be read", () => {
    expect(() => renderedModules("<html></html>")).toThrow("stats.html");
  });
});

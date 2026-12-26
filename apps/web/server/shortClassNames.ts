import path from "node:path";
import type { Plugin as PostcssPlugin } from "postcss";
import type { Plugin } from "vite-plus";
import { shortClassName } from "./shortClassName";

const PANDA_CSS = /\/styled-system\/css\/css\.js$/;
const RUNTIME = path.resolve(import.meta.dirname, "shortClassName.ts");
const CLASS = /\.((?:\\[0-9a-f]{1,6} |\\.|[\w-]|\P{ASCII})+)/giu;
const ESCAPE = /\\(?:([0-9a-f]{1,6}) |(.))/gi;

const unescaped = (name: string) =>
  name.replaceAll(ESCAPE, (_, hex?: string, character?: string) =>
    hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : (character ?? ""),
  );

function swapOnly(source: string, from: string, to: string): string {
  if (source.split(from).length !== 2) {
    throw new Error(`Panda's css.js no longer has one "${from}": has @pandacss/dev changed?`);
  }
  return source.replace(from, to);
}

export function withShortNames(source: string): string {
  const named = swapOnly(source, "hash: false,", "hash: true,");
  const short = swapOnly(named, 'hashFn(path.join(":"))', 'shortClassName(path.join(":"))');
  return `import { shortClassName } from ${JSON.stringify(RUNTIME)}; ${short}`;
}

function shortSelector(selector: string, taken: Map<string, string>): string {
  const renamed = new Set<string>();
  const short = selector.replaceAll(CLASS, (written, escaped: string) => {
    const whole = unescaped(escaped);
    const important = whole.endsWith("!");
    const name = important ? whole.slice(0, -1) : whole;
    const to = shortClassName(name);
    if (to === name) {
      return written;
    }
    const other = taken.get(to) ?? name;
    if (other !== name) {
      throw new Error(
        `"${other}" and "${name}" get the same short class name: change the number a name starts from in apps/web/server/shortClassName.ts.`,
      );
    }
    taken.set(to, name);
    renamed.add(name);
    return `.${to}${important ? String.raw`\!` : ""}`;
  });
  if (renamed.size > 1) {
    throw new Error(
      `"${selector}" names two long classes, so the build cannot tell which is Panda's. Reach a library's part by an attribute or its tag instead.`,
    );
  }
  return short;
}

export function shortSelectors(): PostcssPlugin {
  const taken = new Map<string, string>();
  return {
    postcssPlugin: "flump-short-selectors",
    Once(root) {
      root.walkAtRules("layer", (layer) => {
        if (layer.params.split(".")[0] === "utilities") {
          layer.walkRules((rule) => {
            rule.selectors = rule.selectors.map((selector) => shortSelector(selector, taken));
          });
        }
      });
    },
  };
}

export function shortClassNames(): Plugin {
  return {
    name: "flump-short-class-names",
    enforce: "pre",
    transform(code, id) {
      return PANDA_CSS.test(id.split("?")[0] ?? "")
        ? { code: withShortNames(code), map: null }
        : null;
    },
  };
}

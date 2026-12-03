/**
 * Finds keys repeated within one JSON object (Vite+ migration, 3 Dec 2026). `JSON.parse` keeps the
 * last value without a word, and neither Oxlint nor Oxfmt checks JSON keys, so a repeat would
 * silently drop the first value. Comments and trailing commas are accepted, as tsconfig files
 * use them.
 */

export interface DuplicateKey {
  key: string;
  line: number;
}

/** Every repeated key in `source`, with the line of the repeat. Throws on text that is not JSON. */
export function findDuplicateKeys(source: string): Array<DuplicateKey> {
  let i = 0;
  const found: Array<DuplicateKey> = [];

  const lineAt = (index: number): number => source.slice(0, index).split("\n").length;
  const fail = (what: string): never => {
    throw new Error(`${what} at line ${lineAt(i)}`);
  };

  function skip(): void {
    while (i < source.length) {
      const c = source[i];
      if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "﻿") {
        i += 1;
      } else if (source.startsWith("//", i)) {
        const end = source.indexOf("\n", i);
        i = end === -1 ? source.length : end;
      } else if (source.startsWith("/*", i)) {
        const end = source.indexOf("*/", i + 2);
        if (end === -1) {
          fail("unterminated comment");
        }
        i = end + 2;
      } else {
        return;
      }
    }
  }

  function string(): string {
    const start = i;
    i += 1;
    while (i < source.length && source[i] !== '"') {
      i += source[i] === "\\" ? 2 : 1;
    }
    if (i >= source.length) {
      fail("unterminated string");
    }
    i += 1;
    return JSON.parse(source.slice(start, i)) as string;
  }

  function value(): void {
    skip();
    const c = source[i];
    if (c === "{") {
      object();
    } else if (c === "[") {
      array();
    } else if (c === '"') {
      string();
    } else {
      const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(source.slice(i));
      if (!m) {
        fail("unexpected character");
      }
      i += (m as RegExpExecArray)[0].length;
    }
  }

  function object(): void {
    i += 1;
    const keys = new Set<string>();
    for (;;) {
      skip();
      if (source[i] === "}") {
        i += 1;
        return;
      }
      if (source[i] !== '"') {
        fail("expected a key");
      }
      const at = i;
      const key = string();
      if (keys.has(key)) {
        found.push({ key, line: lineAt(at) });
      }
      keys.add(key);
      skip();
      if (source[i] !== ":") {
        fail("expected a colon");
      }
      i += 1;
      value();
      skip();
      if (source[i] === ",") {
        i += 1;
      } else if (source[i] !== "}") {
        fail("expected a comma");
      }
    }
  }

  function array(): void {
    i += 1;
    for (;;) {
      skip();
      if (source[i] === "]") {
        i += 1;
        return;
      }
      value();
      skip();
      if (source[i] === ",") {
        i += 1;
      } else if (source[i] !== "]") {
        fail("expected a comma");
      }
    }
  }

  value();
  skip();
  if (i < source.length) {
    fail("text after the value");
  }
  return found;
}

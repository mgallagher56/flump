import { describe, expect, test } from "bun:test";
import { findDuplicateKeys } from "./lib/json-duplicate-keys";

describe("findDuplicateKeys", () => {
  test("a key repeated in one object fails, with the line of the repeat", () => {
    expect(findDuplicateKeys('{\n  "a": 1,\n  "b": 2,\n  "a": 3\n}')).toEqual([
      { key: "a", line: 4 },
    ]);
  });

  test("a repeat inside a nested object or an array element is found", () => {
    expect(findDuplicateKeys('{ "x": { "k": 1, "k": 2 }, "y": [{ "z": 1, "z": 2 }] }')).toEqual([
      { key: "k", line: 1 },
      { key: "z", line: 1 },
    ]);
  });

  test("the same key in different objects passes", () => {
    expect(
      findDuplicateKeys('{ "a": { "k": 1 }, "b": { "k": 2 }, "c": [{ "k": 1 }, { "k": 2 }] }'),
    ).toEqual([]);
  });

  test("escaped keys compare by their value", () => {
    expect(findDuplicateKeys(String.raw`{ "a\u0062": 1, "ab": 2 }`)).toEqual([
      { key: "ab", line: 1 },
    ]);
  });

  test("tsconfig-style comments and trailing commas are accepted", () => {
    const source = '{\n  // a comment\n  "a": 1, /* another */\n  "b": [1, 2,],\n}\n';
    expect(findDuplicateKeys(source)).toEqual([]);
  });

  test("strings holding braces, quotes and comment markers do not confuse it", () => {
    expect(findDuplicateKeys(String.raw`{ "a": "{ \"a\": 1 } // x", "b": "/* y */" }`)).toEqual([]);
  });

  test("text that is not JSON throws", () => {
    expect(() => findDuplicateKeys('{ "a": }')).toThrow();
    expect(() => findDuplicateKeys('{ "a": 1 } x')).toThrow();
  });
});

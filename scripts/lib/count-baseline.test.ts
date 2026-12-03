import { describe, expect, test } from "bun:test";
import { parseCountBaseline } from "./count-baseline";

describe("parseCountBaseline", () => {
  test("reads a JSON object of counts", () => {
    expect(parseCountBaseline('{"a.ts": 2, "b.ts": 0}', "x.json")).toEqual({
      "a.ts": 2,
      "b.ts": 0,
    });
  });

  test("throws on anything other than an object", () => {
    expect(() => parseCountBaseline("[1, 2]", "x.json")).toThrow("x.json is not a JSON object");
    expect(() => parseCountBaseline("null", "x.json")).toThrow("x.json is not a JSON object");
  });

  test("throws on a count that is not a number", () => {
    expect(() => parseCountBaseline('{"a.ts": "2"}', "x.json")).toThrow("the count for a.ts");
  });
});

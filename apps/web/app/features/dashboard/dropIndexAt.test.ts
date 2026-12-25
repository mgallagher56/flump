import { describe, expect, it } from "vite-plus/test";
import { dropIndexAt } from "./dropIndexAt";

const at = (key: string, left: number, top: number) => ({ key, left, top, width: 90, height: 40 });
const items = [at("a", 0, 0), at("b", 100, 0), at("c", 0, 50)];

describe("dropIndexAt", () => {
  it.each([
    ["over the second", { x: 150, y: 20 }, 1],
    ["over the third", { x: 10, y: 60 }, 2],
    ["above them all", { x: 10, y: -5 }, 0],
    ["below them all", { x: 10, y: 200 }, 2],
    ["in the space between two", { x: 95, y: 20 }, null],
  ])("%s", (_, point, place) => {
    expect(dropIndexAt(items, point)).toBe(place);
  });

  it("asks for no place when there is nothing to move among", () => {
    expect(dropIndexAt([], { x: 0, y: 0 })).toBeNull();
  });
});

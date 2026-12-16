import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { introsSeenList } from "./profile-view";

describe("introsSeenList", () => {
  it("keeps known intro keys, each once, in the order sent", () => {
    expect(introsSeenList([])).toEqual([]);
    expect(introsSeenList(["tax", "tour"])).toEqual(["tax", "tour"]);
  });

  it("refuses an unknown key, a repeat, null or a non-list with a 400", () => {
    for (const value of [["welcome"], ["tour", "tour"], null, "tour", [1]]) {
      expect(() => introsSeenList(value)).toThrow(BadRequestException);
    }
  });
});

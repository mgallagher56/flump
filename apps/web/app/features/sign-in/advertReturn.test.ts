import { describe, expect, it } from "vite-plus/test";
import { advertIn, withAdvert, withoutAdvert } from "./advertReturn";

const NAME = "meta-budget-jan";

describe("the advert's name in a return path", () => {
  it.each([
    ["/app", `/app?campaign=${NAME}`],
    ["/app/plus?order=1", `/app/plus?order=1&campaign=${NAME}`],
  ])("goes on to %s and comes off again", (path, carried) => {
    expect(withAdvert(path, NAME)).toBe(carried);
    expect(advertIn(carried)).toBe(NAME);
    expect(withoutAdvert(carried)).toBe(path);
  });

  it.each(["/.//evil.example", "/x/..//evil.example", "/%2e//evil.example"])(
    "never turns %s into another site's address",
    (path) => {
      expect(withoutAdvert(`${path}?campaign=x`)).toBe("/evil.example");
      expect(withAdvert(path, NAME)).toBe(`/evil.example?campaign=${NAME}`);
    },
  );

  it("changes nothing without an advert, and takes off a name that is not ours", () => {
    expect(withAdvert("/app", null)).toBe("/app");
    expect(withoutAdvert("/app/budget?tab=a%20b")).toBe("/app/budget?tab=a%20b");
    expect(advertIn("/app?campaign=somebody")).toBeNull();
    expect(withoutAdvert("/app?campaign=somebody")).toBe("/app");
  });
});

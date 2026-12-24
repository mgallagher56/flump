// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { tileTone } from "./areaLook";
import { featureGroups } from "./featureGroups";

const ALL = ["budget", "pay", "savings", "pension", "debt", "mortgage", "sa", "invoicing"];
const groups = featureGroups(ALL);
const toneOf = (key: string) => {
  const page = groups.flatMap(({ pages }) => pages).find((each) => each.key === key);
  return page && tileTone(page);
};

describe("the colour of a tile in the All features grid", () => {
  it.each([
    ["home", "teal"],
    ["accounts", "accent"],
    ["budget", "rose"],
    ["savings", "sage"],
    ["pension", "sky"],
    ["debt", "apricot"],
    ["mortgage", "teal"],
    ["settings", "teal"],
  ])("inks the %s tile %s, as its area is elsewhere", (key, tone) => {
    expect(toneOf(key)).toBe(tone);
  });
});

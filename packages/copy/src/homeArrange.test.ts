import { HOME_CHART_TYPES, HOME_SECTION_ORDER } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { HOME_AREA_NAMES, HOME_CARD_AREA, HOME_CHART_AREA } from "./homeArrange.js";

describe("the areas of the list to add to Home", () => {
  it("names an area for every card and every chart", () => {
    const areas = [
      ...HOME_SECTION_ORDER.map((key) => HOME_CARD_AREA[key]),
      ...HOME_CHART_TYPES.map((type) => HOME_CHART_AREA[type]),
    ];
    expect(Object.keys(HOME_AREA_NAMES)).toEqual(expect.arrayContaining(areas));
  });
});

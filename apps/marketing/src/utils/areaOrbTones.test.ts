import { ICON_TILE_DOMAIN_TONE } from "@repo/ui";
import type { IconTileDomain } from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";
import { JOURNEY_STOPS } from "../components/JourneyStop/journeyStops";
import { AREA_HERO_TONES, GROUP_TONES } from "./areaOrbTones";

/** The site's areas and the app section each one is. */
const AREAS = [
  ["accounts", "accounts"],
  ["budget", "budget"],
  ["pay", "pay"],
  ["savings-and-pension", "savings"],
  ["debt-and-borrowing", "debt"],
] as const satisfies ReadonlyArray<readonly [keyof typeof AREA_HERO_TONES, IconTileDomain]>;

describe("area orb tones", () => {
  it.each(AREAS)(
    "gives %s the colour of the app's %s section everywhere on the site",
    (area, domain) => {
      // The app's accounts tile is named for its old accent colour; its colour is petrol.
      const app = ICON_TILE_DOMAIN_TONE[domain];
      const tone = app === "accent" ? "petrol" : app;
      expect(GROUP_TONES[area]).toBe(tone);
      expect(AREA_HERO_TONES[area][0]).toBe(tone);
      expect(JOURNEY_STOPS.find((stop) => stop.key === area)?.dot).toBe(tone);
    },
  );

  it("never puts rose on the debt page (MC2)", () => {
    expect(AREA_HERO_TONES["debt-and-borrowing"]).not.toContain("rose");
  });
});

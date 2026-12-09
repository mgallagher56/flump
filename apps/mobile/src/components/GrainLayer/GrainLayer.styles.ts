import { StyleSheet } from "react-native";
import type { ImageSourcePropType } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The redesign's two grain strengths (spec 1.1): `figure` is the fainter tile, for headline figures. */
export type GrainStrength = "standard" | "figure";

/**
 * The tile's side in points. The same number as W1's `GRAIN_TILE_PX` in
 * `scripts/generate-grain-tiles.ts`, which renders the tiles: one tile pixel per CSS pixel on web,
 * so one tile per 160 points here keeps the grain at the prototype's scale. `resizeMode="repeat"`
 * drew one tile pixel per device pixel, three times too fine (R3 spike), so the layer lays out a
 * grid of 160 point images instead (coordinator ruling R3 A).
 */
export const GRAIN_TILE_PT = 160;

/**
 * The tiles W1's generator writes into `apps/mobile/assets/grain`, one per strength and theme (one
 * ink per theme, coordinator ruling). Metro bundles each `require` as an image asset.
 */
export const GRAIN_TILES: Record<GrainStrength, Record<Theme["scheme"], ImageSourcePropType>> = {
  standard: {
    light: require("../../../assets/grain/grain-standard-light.webp"),
    dark: require("../../../assets/grain/grain-standard-dark.webp"),
  },
  figure: {
    light: require("../../../assets/grain/grain-figure-light.webp"),
    dark: require("../../../assets/grain/grain-figure-dark.webp"),
  },
};

/** Columns and rows of whole tiles that cover a box, the last ones cut off by the clip. */
type TileGrid = { columns: number; rows: number };

export function tileGrid(width: number, height: number): TileGrid {
  return {
    columns: Math.max(0, Math.ceil(width / GRAIN_TILE_PT)),
    rows: Math.max(0, Math.ceil(height / GRAIN_TILE_PT)),
  };
}

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden" },
    tile: { position: "absolute", width: GRAIN_TILE_PT, height: GRAIN_TILE_PT },
  });

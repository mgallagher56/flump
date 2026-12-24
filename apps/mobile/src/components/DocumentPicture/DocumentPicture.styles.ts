import type { ColorKey } from "@flump/tokens/native";
import {
  DOCUMENT_GRID_WIDTH,
  documentDefinitions,
  documentEffects,
} from "@repo/ui/illustration-data";
import type { DocumentScene } from "@repo/ui/illustration-data";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** How wide a picture may grow, as web's `DocumentIllustration` sizes (sm 280 to xl 400 points). */
const DOCUMENT_PICTURE_WIDTH = { sm: 280, md: 320, lg: 360, xl: 400 } as const;
export type DocumentPictureSize = keyof typeof DOCUMENT_PICTURE_WIDTH;

/**
 * The picture's box: it fills the width it is given up to its size, centred, at the picture's own
 * shape (300 grid units wide by the picture's height), so the whole picture always shows.
 */
export function pictureBox(scene: DocumentScene, size: DocumentPictureSize, width?: number) {
  const aspectRatio = DOCUMENT_GRID_WIDTH / documentDefinitions[scene].height;
  return width === undefined
    ? ({ width: "100%", maxWidth: DOCUMENT_PICTURE_WIDTH[size], aspectRatio } as const)
    : { width, aspectRatio };
}

/**
 * How far, in grid units, a piece's soft shadow can reach past the piece: its drop plus three blur
 * radii, where a Gaussian blur has faded to nothing. Pieces sit up to the picture's edge, so the
 * shadow needs this much room outside the picture's own box. Web's SVG draws it there with
 * `overflow: visible`; react-native-svg clips to its view on Android, which cut the light "No bank
 * login" pill's shadow off in a straight line (4 December 2026). So the drawing is this much bigger
 * than the picture's box on every side and hangs over it, and the layout keeps the picture's shape.
 */
export const SHADOW_BLEED = documentEffects.shadow.offsetY + documentEffects.shadow.blur * 3;

/**
 * The drawing's view, hanging over the picture's box by SHADOW_BLEED on every side. Percentages,
 * since the box's size is only known at layout: left and right are of the box's width (300 grid
 * units), top and bottom of its height (the picture's height).
 */
export function bleedBox(scene: DocumentScene) {
  const across = `${-(SHADOW_BLEED / DOCUMENT_GRID_WIDTH) * 100}%` as const;
  const down = `${-(SHADOW_BLEED / documentDefinitions[scene].height) * 100}%` as const;
  return { position: "absolute", left: across, right: across, top: down, bottom: down } as const;
}

/**
 * The shadow filter's region, as fractions of the shadow's own box (SVG's objectBoundingBox
 * units). The default region (10% each side) is narrower than the blur on the smaller pieces, so
 * it is widened to hold SHADOW_BLEED past the smallest shadowed piece (DocumentPicture.test.tsx
 * checks every picture).
 */
export const SHADOW_FILTER_REGION = {
  x: "-50%",
  y: "-100%",
  width: "200%",
  height: "300%",
} as const;

/** A shape role's native theme colour: the shared data names the token, the theme holds its value. */
export const roleColour = (theme: Theme, token: ColorKey): string => theme.colors[token];

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "center" },
  });

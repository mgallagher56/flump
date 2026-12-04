import type { ColorKey } from "@flump/tokens/native";
import { DOCUMENT_GRID_WIDTH, documentDefinitions } from "@repo/ui/illustration-data";
import type { DocumentScene } from "@repo/ui/illustration-data";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

/** How wide a picture may grow, as web's `DocumentIllustration` sizes (sm 280 to xl 400 points). */
export const DOCUMENT_PICTURE_WIDTH = { sm: 280, md: 320, lg: 360, xl: 400 } as const;
export type DocumentPictureSize = keyof typeof DOCUMENT_PICTURE_WIDTH;

/**
 * The picture's box: it fills the width it is given up to its size, centred, at the picture's own
 * shape (300 grid units wide by the picture's height), so the whole picture always shows.
 */
export function pictureBox(scene: DocumentScene, size: DocumentPictureSize) {
  return {
    width: "100%",
    maxWidth: DOCUMENT_PICTURE_WIDTH[size],
    aspectRatio: DOCUMENT_GRID_WIDTH / documentDefinitions[scene].height,
  } as const;
}

/** A shape role's native theme colour: the shared data names the token, the theme holds its value. */
export const roleColour = (theme: Theme, token: ColorKey): string => theme.colors[token];

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "center" },
  });

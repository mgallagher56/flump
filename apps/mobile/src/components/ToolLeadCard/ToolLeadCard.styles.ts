import type { ColorKey } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { ToolTint } from "../../navigation/toolGroups";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const TINT_FILL = {
  teal: "surface.tint.teal",
  rose: "surface.tint.rose",
  violet: "surface.tint.violet",
  sky: "surface.tint.sky",
} as const satisfies Record<ToolTint, ColorKey>;

/** The tint is a wash over the card's own fill, about a third as strong as the token. */
export const TINT_STRENGTH = { light: 0.34, dark: 0.38 } as const satisfies Record<
  Theme["scheme"],
  number
>;

/** The picture's least width, over the 280 its words need to be 12 points, and its most. */
export const PICTURE_WIDTH = { min: 286, max: 400 } as const;
/** How much of the picture shows, as a share of its width; the card's bottom edge cuts the rest. */
const PICTURE_SHOWN = 0.6;
/** From this card width, at the normal text size, the words sit beside the picture. */
const BESIDE_FROM = 540;
/** The picture's share of the card, under the words and beside them. */
const PICTURE_SHARE = { under: 0.8, beside: 0.55 } as const;

/**
 * How the card lays out in this width (0 where no page has measured it): the picture grows with
 * the card, and on a wide one stands beside the words, so neither leaves an empty half.
 */
export function leadCardLayout(width: number, textScale: number) {
  const beside = width >= BESIDE_FROM * Math.max(textScale, 1);
  const share = width * PICTURE_SHARE[beside ? "beside" : "under"];
  const pictureWidth = Math.round(Math.min(PICTURE_WIDTH.max, Math.max(PICTURE_WIDTH.min, share)));
  return { beside, pictureWidth };
}

export const createStyles = (theme: Theme, pictureWidth: number) =>
  StyleSheet.create({
    tint: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    link: { gap: theme.spacing["3"] },
    linkBeside: { flexDirection: "row", gap: 0 },
    pressed: { backgroundColor: theme.colors["surface.hover"] },
    words: {
      gap: theme.spacing["1"],
      padding: theme.spacing["density.cardPad"],
      paddingBottom: 0,
    },
    wordsBeside: { flexGrow: 1, width: 0, paddingBottom: theme.spacing["density.cardPad"] },
    wordsAlone: { paddingBottom: theme.spacing["density.cardPad"] },
    top: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    title: { flex: 1, fontWeight: "700" },
    arrow: {
      width: theme.sizes.touch,
      height: theme.sizes.touch,
      borderRadius: theme.radii.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors[theme.scheme === "dark" ? "surface.overlay" : "surface.card"],
      boxShadow: theme.shadows.buttonOutline,
    },
    // Taller than a one-line title: it must not push the line under the title down.
    arrowBesideTitle: { marginBottom: -theme.spacing["4"] },
    // Under the words, at the foot of the card.
    lineOverArrow: { marginBottom: theme.spacing["2"] },
    arrowAtFoot: { marginTop: "auto" },
    // On the narrowest phones the picture runs past the card's left edge, which has no words on it.
    picture: {
      alignSelf: "flex-end",
      width: pictureWidth,
      height: Math.round(pictureWidth * PICTURE_SHOWN),
      marginRight: theme.spacing["density.cardPad"],
    },
    pictureBeside: { marginTop: theme.spacing["density.cardPad"] },
  });

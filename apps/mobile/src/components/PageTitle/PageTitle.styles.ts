import { StyleSheet } from "react-native";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ORB_GROUP_BOX } from "../OrbGroup/OrbGroup.styles";

/** The room under the title's words: the heading font's g and y reach a little below its tight line. */
const roomBelow = (theme: Theme, textScale: number) => theme.spacing["1"] * Math.max(textScale, 1);

/** The height of a title of one line beside its orbs. */
export const titleLineHeight = (theme: Theme, textScale: number) =>
  (textStyle("pageTitle").lineHeight ?? 0) * textScale + roomBelow(theme, textScale);

/** The large title's line height and letter spacing, as shares of its size. */
const LARGE_TITLE = { line: 1.1, spacing: -0.02 } as const;

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    // With orbs the block is at least the orb group's height, so the orbs sit inside it and never
    // hang over the rows under it; the clip keeps anything ornamental inside too.
    withOrbs: { minHeight: ORB_GROUP_BOX.height, overflow: "hidden" },
    // The title stops the orb group's width short of the edge, as web's does (PageHeader.styles).
    besideOrbs: {
      paddingRight: ORB_GROUP_BOX.width,
      paddingBottom: roomBelow(theme, textScale),
    },
    // `textScale` is a gallery preview's own scale, which a size set here has to take itself.
    large: {
      fontSize: theme.fontSizes["4xl"] * theme.textScale,
      lineHeight: theme.fontSizes["4xl"] * LARGE_TITLE.line * theme.textScale,
      letterSpacing: theme.fontSizes["4xl"] * LARGE_TITLE.spacing,
      // The line that follows belongs to it, so it stands closer than the page's own gap.
      marginBottom: -theme.spacing["3"],
    },
    // Its first line starts beside the foot of the band, so it wraps before the largest orb. The
    // limit is the same at every text size, as Android barely enlarges type this large: wide enough
    // for "calculators" just under large text (about 280 points), and too narrow for both words at
    // the normal size (about 310).
    underBand: { marginTop: -theme.spacing["8"], maxWidth: 3 * theme.spacing["24"] },
  });

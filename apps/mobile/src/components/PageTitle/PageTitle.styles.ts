import { StyleSheet } from "react-native";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ORB_GROUP_BOX } from "../OrbGroup/OrbGroup.styles";

/** The room under the title's words: the heading font's g and y reach a little below its tight line. */
const roomBelow = (theme: Theme, textScale: number) => theme.spacing["1"] * Math.max(textScale, 1);

/** The height of a title of one line beside its orbs. */
export const titleLineHeight = (theme: Theme, textScale: number) =>
  (textStyle("pageTitle").lineHeight ?? 0) * textScale + roomBelow(theme, textScale);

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
  });

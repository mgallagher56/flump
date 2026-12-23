import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ORB_GROUP_BOX } from "../OrbGroup/OrbGroup.styles";

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    // With orbs the block is at least the orb group's height, so the orbs sit inside it and never
    // hang over the rows under it; the clip keeps anything ornamental inside too.
    withOrbs: { minHeight: ORB_GROUP_BOX.height, overflow: "hidden" },
    // The title stops the orb group's width short of the edge, as web's does (PageHeader.styles).
    // The heading font's g and y reach a little below its tight line, so the clip leaves them room,
    // growing with the text.
    besideOrbs: {
      paddingRight: ORB_GROUP_BOX.width,
      paddingBottom: theme.spacing["1"] * Math.max(textScale, 1),
    },
  });

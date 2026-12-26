import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";

const WORDS_WIDTH = 176;
const COLUMN = { date: 88, hours: 48, money: 88 };

export const createStyles = (theme: Theme, table: boolean, textScale: number) => {
  const largeText = textScale >= LARGE_TEXT_SCALE;
  const column = (width: number) => ({ width: Math.ceil(width * textScale) });
  const ink = theme.colors["material.document.ink"];
  const muted = theme.colors["material.document.inkMuted"];
  const rule = theme.colors["material.document.rule"];
  const ruleStrong = theme.colors["material.document.ruleStrong"];
  return StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    intro: { gap: theme.spacing["2"] },
    actions: { gap: theme.spacing["2"] },
    paper: {
      gap: theme.spacing["5"],
      padding: theme.spacing[table ? "6" : "4"],
      borderWidth: 1,
      borderColor: rule,
      borderRadius: theme.radii.md,
      backgroundColor: theme.colors["material.document.paper"],
    },
    ink: { color: ink },
    muted: { color: muted },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: theme.spacing["4"],
      paddingBottom: theme.spacing["4"],
      borderBottomWidth: 1,
      borderBottomColor: ruleStrong,
    },
    stack: { flexShrink: 1, gap: theme.spacing["1"] },
    title: { marginLeft: "auto", alignItems: "flex-end", gap: theme.spacing["1"] },
    details: { flexDirection: table ? "row" : "column", gap: theme.spacing["5"] },
    half: table ? { flexGrow: 1, width: 0, minWidth: 0 } : {},
    facts: { flexDirection: "row", flexWrap: "wrap", rowGap: theme.spacing["3"] },
    fact: { width: largeText ? "100%" : "50%", paddingRight: theme.spacing["3"] },
    line: {
      flexDirection: largeText ? "column" : "row",
      flexWrap: table || largeText ? "nowrap" : "wrap",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
      borderBottomWidth: 1,
      borderBottomColor: rule,
    },
    headLine: { borderBottomColor: ruleStrong },
    date: column(COLUMN.date),
    words: table
      ? { flexGrow: 1, width: 0, minWidth: 0 }
      : {
          flexGrow: largeText ? 0 : 1,
          flexShrink: largeText ? 0 : 1,
          width: largeText ? "auto" : WORDS_WIDTH,
          gap: theme.spacing["1"],
        },
    figure: {
      ...(table ? column(COLUMN.money) : { marginLeft: "auto" }),
      textAlign: "right",
      fontVariant: ["tabular-nums"],
    },
    hours: column(COLUMN.hours),
    totals: { alignSelf: "flex-end", width: table ? "50%" : "100%", gap: theme.spacing["1"] },
    total: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["4"],
    },
    grand: {
      paddingTop: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: ruleStrong,
    },
    payment: {
      gap: theme.spacing["1"],
      paddingTop: theme.spacing["4"],
      borderTopWidth: 1,
      borderTopColor: rule,
    },
  });
};

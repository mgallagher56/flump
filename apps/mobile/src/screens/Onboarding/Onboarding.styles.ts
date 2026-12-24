import { StyleSheet } from "react-native";
import type { TotalDetail } from "../../components/OnboardingTotal/OnboardingTotal";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The shortest window whose total stays at the foot of the screen while its form scrolls. */
export const PINNED_FROM = 700;
/** Room for the whole total beside the step it stands under, and for its figure, bar and buttons. */
const FULL_FROM = 940;
const BRIEF_FROM = 420;
/** How much of the total shows in the window, less any keyboard, so the form stays in view. */
export const detailOver = (room: number): TotalDetail =>
  room >= FULL_FROM ? "full" : room >= BRIEF_FROM ? "brief" : "figure";
/** From this window height Housing starts with what comes in, so the month reads top to bottom. */
export const ROOMY_FROM = 1000;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Ends at the total, which is its last part: at large text both are in the page.
    sheet: {
      paddingHorizontal: theme.spacing["5"],
      paddingTop: theme.spacing["4"],
      paddingBottom: theme.spacing["3"],
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.colors["material.paper.edge"],
      borderTopLeftRadius: theme.radii.panel,
      borderTopRightRadius: theme.radii.panel,
      backgroundColor: theme.colors["material.paper.fill"],
      boxShadow: theme.shadows.paper,
    },
    grain: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderTopLeftRadius: theme.radii.panel,
      borderTopRightRadius: theme.radii.panel,
    },
    sheetTitle: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    grow: { flex: 1 },
    row: { paddingVertical: theme.spacing["3"] },
    hero: { paddingTop: theme.spacing["4"], paddingBottom: theme.spacing["2"] },
    group: { paddingTop: theme.spacing["4"], paddingBottom: theme.spacing["1"] },
    groupTitle: { color: theme.colors.primary },
    pair: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    pairStacked: { gap: theme.spacing["3"] },
    age: { flex: 2 },
    loan: { flex: 3 },
    readOnly: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["4"],
    },
    reviewRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    reviewWords: { flex: 1 },
    // The word at the end of its target, on the edge the rows end at.
    edit: { alignSelf: "center", justifyContent: "flex-end" },
    // Room between the sheet's stamp and the first line under it.
    review: { paddingTop: theme.spacing["3"] },
    notice: { gap: theme.spacing["2"], paddingBottom: theme.spacing["4"] },
    workings: { gap: theme.spacing["2"], paddingTop: theme.spacing["2"] },
    notes: { gap: theme.spacing["2"], paddingTop: theme.spacing["2"] },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["2"],
      paddingTop: theme.spacing["1"],
    },
    next: { flexGrow: 1, maxWidth: undefined },
  });

import { StyleSheet } from "react-native";
import { WAY_IN_COLUMN } from "../StatusMessage/StatusMessage.styles";

/**
 * The welcome panel above the card spans the card's column (`WAY_IN_COLUMN`: at most 560, centred
 * as the card), the picture centred in it.
 */
export const styles = StyleSheet.create({
  welcome: WAY_IN_COLUMN,
  welcomePanel: { alignItems: "center" },
});

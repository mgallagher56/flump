import { StyleSheet } from "react-native";

/** The welcome panel spans the card's width (at most 560, as the card), the picture centred in it. */
export const styles = StyleSheet.create({
  welcome: { alignSelf: "stretch", maxWidth: 560, width: "100%" },
  welcomePanel: { alignItems: "center" },
});

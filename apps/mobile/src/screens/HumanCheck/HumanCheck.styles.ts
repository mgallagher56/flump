import { StyleSheet } from "react-native";

/** Cloudflare's box for a narrow screen is 140 high; the rest is the page's own edge. */
const FRAME_HEIGHT = 190;

export const styles = StyleSheet.create({
  shown: { height: FRAME_HEIGHT, alignSelf: "stretch" },
  // Out of the way but laid out at its full size: a web view with no size may never run its page.
  unseen: { position: "absolute", left: 0, right: 0, height: FRAME_HEIGHT, opacity: 0 },
  page: { backgroundColor: "transparent" },
});

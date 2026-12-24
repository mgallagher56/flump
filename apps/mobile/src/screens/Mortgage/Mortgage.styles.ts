import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's `promptBlock` width (`maxWidth: 720px`); it equals `PAGE_COLUMN_MAX` only by chance, so it
 * stays its own constant.
 */
const PROMPT_MAX = 720;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** "Mortgage estimates" sits at its own width under the page's line, as web's header action. */
    action: { alignSelf: "flex-start" },
    /**
     * The partial state's one card keeps to 720 on a wide page, as web's `promptBlock`; on a phone
     * and in the 720 column it is the full width, as before.
     */
    prompt: { maxWidth: PROMPT_MAX },
    cost: { gap: theme.spacing["3"] },
    costRows: { gap: theme.spacing["2"] },
  });

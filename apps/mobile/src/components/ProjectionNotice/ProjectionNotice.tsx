import { SCENARIO } from "@flump/copy/budget";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { DisclosurePill } from "../DisclosurePill/DisclosurePill";
import { Icon } from "../Icon/Icon";
import { Text } from "../Text/Text";
import { createStyles } from "./ProjectionNotice.styles";

export interface ProjectionNoticeProps {
  /**
   * A page's own caveat, shown first inside the same note before the fixed words, which stay
   * unchanged (web's `lead`, E16 P4.1): the Debt screen's budget and APR sentences (S11).
   */
  lead?: string;
  /** Only the `lead`, under a notice the screen has already shown. Nothing without a `lead`. */
  leadOnly?: boolean;
  /** Defaults to "projection-notice". */
  testID?: string;
}

/** The wording after the short line, derived from the full text (never retyped). */
const NOTICE_REST = SCENARIO.notice.slice(SCENARIO.noticeShort.length + 1);

/**
 * The one quiet notice on a projection, as web's `ProjectionNotice`: the short line "Guidance, not
 * advice." is always visible and never reworded (R6), with the rest of the fixed words one press
 * away on "About these estimates" (owner decision, 19 December 2026). A `lead` stays in full.
 * Quiet text under a hairline, with no box and no warning colour. One per page.
 */
export function ProjectionNotice({
  lead,
  leadOnly = false,
  testID = "projection-notice",
}: ProjectionNoticeProps) {
  const theme = useTheme();
  const wordsLine = theme.textStyles["body.sm"].lineHeight * useTextScale();
  // Without a lead the pill shares the first line and is the taller of the two.
  const firstLine = lead ? wordsLine : Math.max(wordsLine, theme.spacing["6"]);
  const styles = useMemo(() => createStyles(theme, firstLine), [theme, firstLine]);
  const [open, setOpen] = useState(false);
  if (leadOnly) {
    return lead ? (
      <View style={styles.base} testID={`${testID}-lead`}>
        <Text textStyle="body.sm" color="secondary">
          {lead}
        </Text>
      </View>
    ) : null;
  }
  return (
    // Not `accessible` as a whole: that would make VoiceOver read the note as one element and
    // leave "About these estimates" unreachable. The words and the button are separate stops.
    <View style={styles.base} testID={testID}>
      <View style={styles.icon} testID={`${testID}-icon`}>
        <Icon name="info" size="sm" stamp="small" />
      </View>
      <View style={styles.text}>
        <View style={styles.line}>
          <Text textStyle="body.sm" color="secondary" style={styles.words}>
            {lead ? `${lead} ${SCENARIO.noticeShort}` : SCENARIO.noticeShort}
          </Text>
          <DisclosurePill
            quiet
            label={SCENARIO.noticeMore}
            open={open}
            onPress={() => setOpen((was) => !was)}
            testID={`${testID}-more`}
          />
        </View>
        {open ? (
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-rest`}>
            {NOTICE_REST}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

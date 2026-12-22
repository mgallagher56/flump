import { formatRelativeTime } from "@flump/format";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { SAVED_FIGURES } from "../../copy/offline";
import { useRouteWideSide } from "../../navigation/routeColumn";
import { useKeepTitleInHeader } from "../../navigation/scrollingTitle";
import { useWindowPageSides } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./SavedFiguresFrame.styles";

export interface SavedFiguresFrameProps {
  /**
   * When Flump last sent the oldest of the figures shown (ms since the epoch), or null online: the
   * screen alone, with no notice, in the same place, so a screen is never rebuilt (and what it holds
   * never lost) when the connection drops or returns.
   */
  savedAt: number | null;
  /** The phone's clock now, injected so the age is testable. */
  now: number;
  /** A reconnect from Try again is running. */
  checking: boolean;
  onTryAgain: () => void;
  /**
   * What the notice says of changes, in place of "Changes need a connection.": on a phone that
   * keeps some changes to send later (11 December 2026), that some are kept and how many wait.
   */
  changesNote?: string;
  /**
   * The changes kept here that need the person: inside the notice's box offline (one notice on the
   * page), in their own place above the screen online.
   */
  checks?: ReactNode;
  /** The screen showing the saved figures. */
  children?: ReactNode;
}

/**
 * Saved figures shown offline (E12 S7): a fixed notice above the screen saying they are from the
 * last time Flump was reached and how long ago, that changes need a connection, and Try again. The
 * notice stays put while the screen scrolls, so the figures are never read without it.
 */
export function SavedFiguresFrame({
  savedAt,
  now,
  checking,
  onTryAgain,
  changesNote = SAVED_FIGURES.changes,
  checks,
  children,
}: SavedFiguresFrameProps) {
  const theme = useTheme();
  // Above the page, lined up with the page's column.
  const { left, right } = useWindowPageSides(theme, useRouteWideSide());
  const styles = useMemo(() => createStyles(theme, { left, right }), [theme, left, right]);
  // A clock a little behind the server's never says "in 2 minutes".
  const when = savedAt === null ? null : formatRelativeTime(Math.min(savedAt, now), now);
  // One paragraph, read out as written: two Text nodes were joined by the screen reader as
  // "just now., Changes". Try again sits in the same box, so at 200% text the notice takes less room.
  const message = when === null ? null : `${SAVED_FIGURES.lastUpdated(when)} ${changesNote}`;
  // The page's title comes first, then the notice, then the page.
  useKeepTitleInHeader(message !== null || Boolean(checks));
  return (
    <View style={styles.frame}>
      {message === null ? null : (
        <View style={styles.notice} testID="saved-figures-box">
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            accessibilityLabel={message}
            testID="saved-figures-notice"
          >
            {message}
          </Text>
          <View style={styles.action}>
            <Button
              label={SAVED_FIGURES.tryAgain}
              variant="secondary"
              pending={checking}
              onPress={onTryAgain}
            />
          </View>
          {checks}
        </View>
      )}
      {message === null ? checks : null}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

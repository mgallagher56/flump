import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE, useTextScale } from "../../theme/useTextScale";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import {
  cornerTrigger,
  createStyles,
  rowTriggerAtEnd,
  rowTriggerBeside,
  rowTriggerOverlap,
  stackedTrigger,
  stackedTriggerAtEnd,
  triggerInRoom,
} from "./InfoTip.styles";
import type { CornerPlace, RowRoom } from "./InfoTip.styles";

export interface InfoTipProps {
  /** What the tip explains, used for the default trigger label `About {term}`. */
  term: string;
  /** Plain-English explanation shown when expanded. */
  body: string;
  /** Accessible name for the trigger button. Defaults to `About {term}`. */
  label?: string;
  /** Defaults to closed. */
  initiallyOpen?: boolean;
  /** Optional label node placed beside the trigger; the expanded panel stays full width below. */
  children?: ReactNode;
  /** A heading over the body in the panel ("How this is worked out"), read before it. */
  title?: string;
  /** What a screen reader hears for the body, when it differs from the text ("minus", "equals"). */
  spokenBody?: string;
  /** Laid-out content shown in place of `body` (a working's lines); `body` stays its plain text. */
  content?: ReactNode;
  /** The "i" on the small stamp (spec 3.4), as an explained figure's button is (G15); `hero` on the hero card. */
  stamp?: boolean | "hero";
  /** The label slot takes the row's width, the "i" at its end (a total row: words, then figure). */
  fill?: boolean;
  /**
   * What sits at the far end of the label's row, past the "i": a total's figure. The "i" stays with
   * the words it explains, so the figure ends on the same edge as the figures in the rows around it.
   * From 150% text it goes under the label.
   */
  end?: ReactNode;
  /**
   * Beside a label, the 48 point target reaches back over the label's end so the row keeps only
   * the glyph's width (a half-width KPI card). Off, it reaches forward into the row's free end
   * instead, and its pressed square never covers the words (a full-width hero). Defaults to on.
   */
  reachBack?: boolean;
  /**
   * Off, the button and panel are left out and only the label is drawn, in the same place, so a
   * screen that withdraws the tip (Hide amounts, E12 S18) keeps the label mounted. Defaults to on.
   */
  offered?: boolean;
  corner?: CornerPlace;
  room?: RowRoom;
  besideControl?: boolean;
  control?: { open: boolean; onOpenChange: (open: boolean) => void };
  testID?: string;
}

export type InfoPanelProps = Pick<
  InfoTipProps,
  "title" | "body" | "spokenBody" | "content" | "testID"
>;

const spokenPanel = ({ title, body, spokenBody }: InfoPanelProps): string =>
  [title, spokenBody ?? body].filter(Boolean).join(". ");

export function InfoPanel({ title, body, spokenBody, content, testID }: InfoPanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      accessible
      accessibilityLabel={
        title || spokenBody ? spokenPanel({ title, body, spokenBody }) : undefined
      }
      style={styles.panel}
      testID={testID ? `${testID}-body` : undefined}
    >
      {title ? (
        <Text textStyle="label.md" testID={testID ? `${testID}-title` : undefined}>
          {title}
        </Text>
      ) : null}
      {content ?? (
        <Text textStyle="body.sm" tabular={title !== undefined} color="secondary">
          {body}
        </Text>
      )}
    </View>
  );
}

/** An `InfoTip` in its two parts, for a caller that draws something between them. */
export interface InfoTipParts {
  /** The label with its button beside it, or the button alone; null when there is neither. */
  row: ReactNode;
  /** The explanation, or null while closed. */
  panel: ReactNode;
}

/**
 * `InfoTip` as its row and its panel, with one open state. A headline figure draws its figure
 * between them, so opening the explanation never moves the figure being read.
 */
export function useInfoTip({
  term,
  body,
  label,
  initiallyOpen = false,
  children,
  title,
  spokenBody,
  content,
  stamp = false,
  fill = false,
  end,
  reachBack = true,
  offered = true,
  corner,
  room,
  besideControl = false,
  control,
  testID,
}: InfoTipProps): InfoTipParts {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [ownOpen, setOwnOpen] = useState(initiallyOpen);
  const open = control ? control.open : ownOpen;
  const setOpen = control ? control.onOpenChange : setOwnOpen;
  // Withdrawn (Hide amounts, E12 S18), the tip closes, so offering it again shows it closed.
  if (!offered && ownOpen) {
    setOwnOpen(false);
  }
  const textScale = useTextScale();
  // A full-width row (`reachBack` off: the hero's label and caption) keeps the whole 48 point
  // target beside its words. At large text that column is too narrow for a sentence, and the
  // hero's caption broke one word per line (device check at the largest iOS size, 16 Dec 2026).
  // From 150%, as every other side-by-side row does (`useLargeText`), the words take the whole
  // width and the "i" goes under them.
  const stacked = Boolean(children) && !reachBack && !room && textScale >= LARGE_TEXT_SCALE;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      AccessibilityInfo.announceForAccessibility(spokenPanel({ title, body, spokenBody }));
    }
  };

  const trigger = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `About ${term}`}
      accessibilityState={{ expanded: open }}
      // Opening reads the body out instead.
      quietState={open}
      android_ripple={{ color: theme.colors["surface.subtle"] }}
      style={({ pressed }) => [
        styles.trigger,
        children && !stacked ? styles.triggerInRow : null,
        children
          ? room
            ? triggerInRoom(theme, textScale, room)
            : reachBack
              ? [styles.rowTrigger, rowTriggerOverlap(theme, textScale, Boolean(stamp))]
              : fill && !besideControl
                ? stacked
                  ? stackedTriggerAtEnd(theme, textScale)
                  : rowTriggerAtEnd(theme, textScale)
                : stacked
                  ? stackedTrigger(theme, textScale, Boolean(stamp))
                  : [
                      rowTriggerBeside(theme, textScale, Boolean(stamp)),
                      besideControl ? styles.levelTrigger : null,
                    ]
          : corner
            ? cornerTrigger(theme, textScale, corner)
            : null,
        pressedStyle(pressed, Platform.OS),
      ]}
      testID={testID ? `${testID}-trigger` : undefined}
      onPress={toggle}
    >
      <Icon
        name="info"
        size="sm"
        color={stamp === "hero" ? "onHero" : "secondary"}
        stamp={stamp === "hero" ? "hero" : stamp ? "small" : "none"}
      />
    </Pressable>
  );

  const labelled = children ? (
    <View
      style={stacked ? styles.rowStacked : [styles.row, room ? styles.rowInRoom : null]}
      testID={testID ? `${testID}-row` : undefined}
    >
      <View
        style={[styles.labelSlot, fill ? styles.fill : null, stacked ? styles.slotStacked : null]}
      >
        {children}
      </View>
      {offered ? trigger : null}
    </View>
  ) : offered ? (
    trigger
  ) : null;

  const row =
    labelled && end ? (
      <View style={textScale >= LARGE_TEXT_SCALE ? styles.endUnder : styles.endBeside}>
        <View style={textScale >= LARGE_TEXT_SCALE ? styles.overEnd : styles.besideEnd}>
          {labelled}
        </View>
        <View style={textScale >= LARGE_TEXT_SCALE ? null : styles.end}>{end}</View>
      </View>
    ) : (
      labelled
    );

  const panel = open ? (
    <InfoPanel
      title={title}
      body={body}
      spokenBody={spokenBody}
      content={content}
      testID={testID}
    />
  ) : null;
  return { row, panel };
}

/**
 * Quiet "i" button that toggles a plain-English explanation in place and announces it to screen
 * readers when opened. Keeps a 48 by 48 point target via `Pressable`.
 */
export function InfoTip(props: InfoTipProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { row, panel } = useInfoTip(props);
  return (
    <View style={styles.base} testID={props.testID}>
      {row}
      {panel}
    </View>
  );
}

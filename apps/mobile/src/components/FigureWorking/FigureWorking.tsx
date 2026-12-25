import {
  FIGURE_WORKING_TITLE,
  figureWorkingButtonLabel,
  formatFigureWorking,
  spokenWorkingText,
} from "@flump/finance-engine/accounts";
import type {
  FigureWorking as FigureWorkingModel,
  FormattedFigureWorking,
  FormattedFigureWorkingRow,
} from "@flump/finance-engine/accounts";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { InfoTip } from "../InfoTip/InfoTip";
import type { InfoTipProps } from "../InfoTip/InfoTip";
import { Text } from "../Text/Text";
import { createStyles } from "./FigureWorking.styles";

export interface FigureWorkingProps {
  /** The engine's working for the figure on this line, built by the same call as the figure. */
  working: FigureWorkingModel | null | undefined;
  /** The figure's label, drawn beside the button; the panel opens full width under both. */
  children?: ReactNode;
  /** The label slot takes the row's width (a total row), as `InfoTip`'s `fill`. */
  fill?: boolean;
  /** The figure at the far end of the line, past the button, as `InfoTip`'s. */
  end?: ReactNode;
  /** Whether the button's target reaches back over the label, as `InfoTip`'s. Defaults to on. */
  reachBack?: boolean;
  /** Off, the button is left out and the label stays mounted where it was, as `InfoTip`'s. */
  offered?: boolean;
  /** The button's stamp, as `InfoTip`'s: `hero` on the hero card. Defaults to the small stamp. */
  stamp?: InfoTipProps["stamp"];
  testID?: string;
}

/**
 * The working, or null when its parts do not add up to its total. That is a builder bug: in a
 * development build (and the tests) it throws so it is caught there; a release build leaves the
 * working out, so the screen never shows a sum that does not add up (web's `FigureWorking`).
 */
export function formattedOrNull(
  working: FigureWorkingModel,
  dev: boolean = __DEV__,
): FormattedFigureWorking | null {
  try {
    return formatFigureWorking(working);
  } catch (error) {
    if (dev) {
      throw error;
    }
    return null;
  }
}

/** One line as a screen reader hears it: the sign as a word, then what it is and its amount. */
function spokenRow(row: FormattedFigureWorkingRow): string {
  return [row.op?.spoken, row.label, spokenWorkingText(row.amount)].filter(Boolean).join(" ");
}

/** What a screen reader hears for a laid-out working: each line, its sign as a word, then notes. */
function spokenWorking(formatted: FormattedFigureWorking): string {
  if (!formatted.rows || !formatted.result) {
    return formatted.spoken;
  }
  return [...formatted.rows.map(spokenRow), spokenRow(formatted.result), ...formatted.notes].join(
    ". ",
  );
}

function WorkingRow({ row, result }: { row: FormattedFigureWorkingRow; result?: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const amount = (
    <Text
      textStyle={result ? "label.md" : "body.sm"}
      tabular
      style={stacked ? null : styles.amount}
    >
      {row.amount}
    </Text>
  );
  return (
    <View style={[styles.row, result ? styles.result : null]}>
      <Text textStyle="body.sm" color="muted" style={styles.op}>
        {row.op?.visual ?? ""}
      </Text>
      <View style={styles.label}>
        <Text
          wholeWords
          textStyle={result ? "label.md" : "body.sm"}
          color={result ? "primary" : "secondary"}
        >
          {row.label}
        </Text>
        {stacked ? amount : null}
      </View>
      {stacked ? null : amount}
    </View>
  );
}

/** The working laid out: one line per amount, the answer on its own line, then short notes. */
function WorkingLines({ formatted }: { formatted: FormattedFigureWorking }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.lines}>
      {formatted.rows && formatted.result ? (
        <>
          {formatted.rows.map((row, index) => (
            <WorkingRow key={`${index}-${row.label}`} row={row} />
          ))}
          <WorkingRow result row={formatted.result} />
        </>
      ) : (
        <Text textStyle="body.sm" tabular color="secondary">
          {formatted.sentence}
        </Text>
      )}
      {formatted.notes.map((note) => (
        <Text key={note} textStyle="label.sm" color="muted" style={styles.note}>
          {note}
        </Text>
      ))}
    </View>
  );
}

/** What an `InfoTip` shows for a working, or null when there is none to show (`formattedOrNull`). */
export function workingTip(
  working: FigureWorkingModel | null,
): Pick<
  InfoTipProps,
  "term" | "label" | "title" | "body" | "spokenBody" | "content" | "stamp"
> | null {
  const formatted = working ? formattedOrNull(working) : null;
  if (!working || !formatted) {
    return null;
  }
  return {
    term: working.figureLabel,
    label: figureWorkingButtonLabel(working.figureLabel),
    title: FIGURE_WORKING_TITLE,
    body: formatted.text,
    spokenBody: spokenWorking(formatted),
    content: <WorkingLines formatted={formatted} />,
    stamp: true,
  };
}

const NO_WORKING = { term: "", body: "" };

/**
 * An explained figure's button (W5, G15; web's `FigureWorking`): a small stamp "i" beside the
 * figure's label, named for its figure ("How left over each month is worked out"), that opens
 * "How this is worked out" in place with the real numbers. Opens on a tap, never on its own;
 * a screen reader hears "minus" and "equals" for the signs. Built on `InfoTip`, so it keeps the
 * 48 point target and announces the working when opened.
 */
export function FigureWorking({
  working,
  children,
  fill,
  end,
  reachBack,
  offered,
  stamp = true,
  testID,
}: FigureWorkingProps) {
  const tip = workingTip(working ?? null);
  if (!tip && !end) {
    return children ?? null;
  }
  return (
    <InfoTip
      {...(tip ?? NO_WORKING)}
      stamp={stamp}
      fill={fill}
      end={end}
      reachBack={reachBack}
      // With no working the line keeps its figure at the end, and has no button.
      offered={tip ? offered : false}
      testID={testID}
    >
      {children}
    </InfoTip>
  );
}

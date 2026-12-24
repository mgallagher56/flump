import { SETUP_TOTAL } from "@flump/copy/onboarding";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";
import type { StepTotal, TotalPart } from "../../features/onboarding/stepTotal";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { DashRule } from "../DashRule/DashRule";
import { formatWholePounds, Money } from "../Money/Money";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles, PART_FILL } from "./OnboardingTotal.styles";

/**
 * `brief` leaves out what each part is and the notes (`TotalWorkings`), so it keeps one height
 * whatever is typed; `figure` leaves out all but the figure, for the least room over the keyboard.
 */
export type TotalDetail = "full" | "brief" | "figure";

export interface OnboardingTotalProps {
  total: StepTotal;
  /** Defaults to `full`. */
  detail?: TotalDetail;
  /** The step's buttons. */
  children?: ReactNode;
  testID?: string;
}

/**
 * The stub at the foot of a set-up step's sheet: what the answers come to, how it is made up, and
 * the step's buttons. It follows each answer as it is typed. Unknown reads "Not set", never £0; a
 * figure whose rates are not published is a line in its place.
 */
export function OnboardingTotal({
  total,
  detail = "full",
  children,
  testID = "onboarding-total",
}: OnboardingTotalProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const known = total.value !== null;
  return (
    <View style={[styles.stub, detail === "full" ? null : styles.compact]} testID={testID}>
      <View style={styles.tear}>
        <DashRule weight="tear" />
      </View>
      <View style={[styles.notch, styles.notchStart]} />
      <View style={[styles.notch, styles.notchEnd]} />
      <View style={styles.line}>
        <View style={styles.name}>
          <Text textStyle="label.md">{total.label}</Text>
          {total.estimated && known ? <StatusBadge label={SETUP_TOTAL.estimated} /> : null}
        </View>
        {total.refusal ? null : known ? (
          <Money value={total.value} size="hero" color="heroFigure" testID={`${testID}-figure`} />
        ) : (
          <Text textStyle="heading.md" color="secondary" testID={`${testID}-figure`}>
            {SETUP_TOTAL.notSet}
          </Text>
        )}
      </View>
      {total.refusal ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-refusal`}>
          {total.refusal}
        </Text>
      ) : null}
      {detail === "figure" || total.typed ? null : <Bars total={total} testID={testID} />}
      {detail === "full" ? <TotalWorkings total={total} /> : null}
      {detail === "figure" ? null : children}
    </View>
  );
}

const drawnParts = ({ parts }: StepTotal) => parts.filter((part) => part.value > 0);

const partFill = (part: TotalPart, theme: Theme) => ({
  backgroundColor: theme.colors[PART_FILL[part.kind].colour],
  opacity: PART_FILL[part.kind].opacity,
});

/** Whether there is anything for `TotalWorkings` to say. */
export const hasWorkings = (total: StepTotal): boolean =>
  drawnParts(total).length > 0 || total.notes.length > 0;

/** What each part of the bar is, and the notes: in the total, or on the page above a brief one. */
export function TotalWorkings({ total }: { total: StepTotal }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const drawn = drawnParts(total);
  return (
    <>
      {drawn.length > 0 ? (
        <View style={styles.key}>
          {drawn.map((part) => (
            <View
              key={part.kind}
              style={styles.keyItem}
              accessible
              accessibilityLabel={spokenPart(part)}
            >
              <View style={[styles.dot, partFill(part, theme)]} />
              <Text textStyle="body.sm" color="secondary">
                {part.label}
              </Text>
              {part.shown ? (
                <Text textStyle="numeric.sm" tabular>
                  {formatWholePounds(part.value)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {total.notes.map((note) => (
        <Text key={note} textStyle="body.sm" color="secondary">
          {note}
        </Text>
      ))}
    </>
  );
}

function Bars({ total, testID }: { total: StepTotal; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { parts, compared } = total;
  const largest = Math.max(...parts.map((part) => part.value), 1);
  const size = ({ value }: TotalPart): ViewStyle =>
    compared ? { width: `${(value / largest) * 100}%` } : { flexGrow: value };
  const drawn = drawnParts(total);
  return (
    <View
      style={compared ? styles.compared : styles.meter}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`${testID}-bars`}
    >
      {drawn.length === 0 ? <View style={[styles.bar, styles.barEmpty]} /> : null}
      {drawn.map((part) => (
        <View
          key={part.kind}
          style={[styles.bar, compared ? styles.barAlone : null, partFill(part, theme), size(part)]}
        />
      ))}
    </View>
  );
}

const spokenPart = (part: TotalPart) =>
  part.shown ? `${part.label}: ${formatWholePounds(part.value)}` : part.label;

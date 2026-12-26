import { createContext, useContext, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewInstance } from "react-native";
import { FieldFrame } from "../../device/keyboardInset";
import type { FieldFrameValue } from "../../device/keyboardInset";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { InfoTip } from "../InfoTip/InfoTip";
import type { InfoTipProps } from "../InfoTip/InfoTip";
import { Text } from "../Text/Text";
import { createStyles, labelRoom } from "./FormField.styles";

export interface FormFieldProps {
  /** Shown above the control. Give the control the same words as its accessibilityLabel. */
  label: string;
  info?: Pick<InfoTipProps, "term" | "label" | "body" | "testID">;
  /** Help under the control, in secondary text. */
  hint?: string;
  /** What is wrong and how to fix it. The only red in a form. */
  error?: string | null;
  /** The control. */
  children: ReactNode;
  /**
   * `stack` (default): the label over the control. `row`: the label and hint at the start and the
   * control at the end, stacked again at large text (the set-up form's paper).
   */
  layout?: "stack" | "row";
  testID?: string;
}

/**
 * How many times the what-if around a field was reset ("Reset to saved figures", S18 ruling 7):
 * each reset draws the control afresh, so words it could not read go with the figures, even where
 * the figure put back is the one the field already held. 0 outside a what-if.
 */
export const FieldResets = createContext(0);

/** The field's error, for the control inside it to say with its own name (S8 device check). */
const FieldError = createContext<string | null>(null);

/**
 * A control's accessible name with its field's error after it ("Name. Enter a name for this
 * account."). The name is the one channel every screen reader reads on a text field: Android
 * exposes no hint on one (device re-check, 27 Nov 2026), so an error in the hint went unheard.
 */
export function useFieldName(name: string): string {
  const error = useContext(FieldError);
  if (!error) {
    return name;
  }
  return `${name}. ${error.endsWith(".") ? error : `${error}.`}`;
}

/**
 * A label, a control, an optional hint and an error read out when it appears. The control inside
 * brings the whole field, its lines included, above the keyboard when it gains focus (`FieldFrame`).
 */
export function FormField({
  label,
  info,
  hint,
  error,
  children,
  layout = "stack",
  testID,
}: FormFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const frame = useRef<ViewInstance>(null);
  const frameValue = useMemo<FieldFrameValue>(() => ({ view: frame }), []);
  const resets = useContext(FieldResets);
  const largeText = useLargeText();
  const control = (
    <FieldFrame.Provider value={frameValue}>
      <FieldError.Provider key={resets} value={error ?? null}>
        {children}
      </FieldError.Provider>
    </FieldFrame.Provider>
  );
  const help = hint ? (
    <Text textStyle="body.sm" color="secondary">
      {hint}
    </Text>
  ) : null;
  const labelText = <Text textStyle="label.md">{label}</Text>;
  const name = info ? (
    <InfoTip {...info} room={labelRoom(theme)}>
      {labelText}
    </InfoTip>
  ) : (
    labelText
  );
  if (layout === "row") {
    return (
      <View ref={frame} style={styles.base} testID={testID}>
        <View style={largeText ? styles.base : styles.row}>
          <View key={largeText ? "stacked" : "beside"} style={largeText ? null : styles.words}>
            {name}
            {help}
          </View>
          {control}
        </View>
        {error ? <ErrorLine error={error} /> : null}
      </View>
    );
  }
  return (
    <View ref={frame} style={styles.base} testID={testID}>
      {name}
      {control}
      {help}
      {error ? <ErrorLine error={error} /> : null}
    </View>
  );
}

const ErrorLine = ({ error }: { error: string }) => (
  <Text textStyle="body.sm" color="danger" accessibilityLiveRegion="polite">
    {error}
  </Text>
);

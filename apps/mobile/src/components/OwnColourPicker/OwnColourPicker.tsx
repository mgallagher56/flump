import { isOwnColour } from "@flump/api-contract";
import type { AppColour, OwnColour } from "@flump/api-contract";
import { hueName, OWN_COLOUR } from "@flump/copy/ownColour";
import { appColours, MINT_SWATCH } from "@flump/tokens/app-colours";
import { dark, light } from "@flump/tokens/native";
import { nativeOwnColour } from "@flump/tokens/native-own-colour";
import { wheelColour, wheelPoint } from "@flump/tokens/own-colour";
import type { WheelPoint } from "@flump/tokens/own-colour";
import { useDeferredValue, useMemo, useState } from "react";
import { View } from "react-native";
import { useBackSwipeFromEdgeOnly } from "../../navigation/useBackSwipeFromEdgeOnly";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ColourSlider } from "../ColourSlider/ColourSlider";
import { ColourWheel } from "../ColourWheel/ColourWheel";
import { Text } from "../Text/Text";
import { createStyles } from "./OwnColourPicker.styles";

const WHEEL = 200;
const ROUND = Array.from({ length: 25 }, (_, at) => wheelColour({ hue: at * 15, strength: 1 }));
const NO_STRENGTH = wheelColour({ hue: 0, strength: 0 });
const THEMES = { light, dark };

/** Where the wheel opens. A named colour is its sample. */
const startOf = (colour: AppColour | null): string => {
  if (colour === null) {
    return MINT_SWATCH[1];
  }
  return isOwnColour(colour) ? colour : appColours[colour].swatch[1];
};

export interface OwnColourPickerProps {
  /** The colour the app shows, or null for mint. */
  colour: AppColour | null;
  /** Where the wheel opens. */
  start: AppColour | null;
  saving?: boolean;
  /** Nothing can be saved now (offline). */
  disabled?: boolean;
  onSave: (colour: OwnColour) => void;
}

/** Any colour for the app (web's wheel under "Your own"). Nothing is saved until the button is pressed. */
export function OwnColourPicker({
  colour: shown,
  start,
  saving = false,
  disabled = false,
  onSave,
}: OwnColourPickerProps) {
  useBackSwipeFromEdgeOnly();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Until it is moved, the wheel holds exactly the colour it opened on.
  const [moved, setMoved] = useState<WheelPoint | null>(null);
  const colour = moved ? wheelColour(moved) : startOf(start);
  const point = moved ?? wheelPoint(colour);
  const hue = Math.round(point.hue) % 360;
  const strength = Math.round(point.strength * 100);
  // The mark follows the finger; the samples, which take more working out, may come a frame later.
  const sampled = useDeferredValue(colour);
  const samples = useMemo(() => {
    const own = nativeOwnColour(sampled);
    return (["light", "dark"] as const).map((scheme) => ({
      scheme,
      colors: { ...THEMES[scheme].colors, ...own[scheme].colors },
    }));
  }, [sampled]);
  return (
    <View style={styles.root} testID="own-colour-picker">
      <View style={styles.wheel}>
        <ColourWheel size={WHEEL} point={point} colour={colour} onChange={setMoved} />
      </View>
      <ColourSlider
        label={OWN_COLOUR.hue}
        value={hue}
        max={359}
        step={10}
        valueText={`${hueName(hue)}, ${hue}`}
        colours={ROUND}
        testID="own-colour-hue"
        onChange={(next) => setMoved({ ...point, hue: next })}
      />
      <ColourSlider
        label={OWN_COLOUR.strength}
        value={strength}
        max={100}
        step={5}
        valueText={`${strength}%`}
        colours={[NO_STRENGTH, wheelColour({ hue, strength: 1 })]}
        testID="own-colour-strength"
        onChange={(next) => setMoved({ ...point, strength: next / 100 })}
      />
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={OWN_COLOUR.sample}
        style={styles.samples}
      >
        {samples.map(({ scheme, colors }) => (
          // Inline: a sample is drawn in its own theme and the picked colour, not in the app's.
          <View
            key={scheme}
            testID={`own-colour-sample-${scheme}`}
            style={[
              styles.sample,
              {
                backgroundColor: colors["surface.canvas"],
                borderColor: colors["border.strong"],
              },
            ]}
          >
            <View
              style={[
                styles.sampleCard,
                {
                  backgroundColor: colors["surface.hero"],
                  borderColor: colors["border.hero"],
                },
              ]}
            >
              <Text textStyle="label.md" style={{ color: colors["text.onHero"] }}>
                {OWN_COLOUR[scheme]}
              </Text>
            </View>
            <View style={[styles.sampleButton, { borderColor: colors.primary }]}>
              <Text textStyle="label.md" style={{ color: colors.primary }}>
                {OWN_COLOUR.button}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Text textStyle="body.sm" color="secondary">
        {OWN_COLOUR.note}
      </Text>
      <Button
        label={OWN_COLOUR.save}
        pending={saving}
        disabled={disabled || (colour === shown && !saving)}
        testID="own-colour-save"
        onPress={() => {
          if (isOwnColour(colour)) {
            onSave(colour);
          }
        }}
      />
    </View>
  );
}

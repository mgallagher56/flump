import { isOwnColour } from "@flump/api-contract";
import type { AppColour, OwnColour } from "@flump/api-contract";
import { APP_COLOUR, APP_COLOUR_CHOICES, APP_COLOUR_NAMES } from "@flump/copy/appColours";
import type { AppColourChoice } from "@flump/copy/appColours";
import { APP_COLOUR_PLUS_NOTE, PLUS_PROMPT_LINK } from "@flump/copy/plan";
import { appColours, MINT_SWATCH } from "@flump/tokens/app-colours";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ColourWheelDrawing } from "../ColourWheel/ColourWheel";
import { OptionList } from "../OptionList/OptionList";
import { OwnColourPicker } from "../OwnColourPicker/OwnColourPicker";
import { Text } from "../Text/Text";
import { createStyles } from "./AppColourSetting.styles";

const swatchOf = (choice: AppColourChoice, size: number) =>
  choice === "own" ? (
    <ColourWheelDrawing size={size} />
  ) : (
    (choice === "mint" ? MINT_SWATCH : appColours[choice].swatch)[1]
  );

export interface AppColourSettingProps {
  /** The colour the app shows, or null for mint. */
  colour: AppColour | null;
  /** Whether the person has Flump Plus. Without it every colour but mint waits. */
  hasPlus: boolean;
  /** Saving: presses wait. */
  busy?: boolean;
  /** Nothing can be saved now (offline). */
  disabled?: boolean;
  onChange: (next: AppColour | null) => void;
  /** Opens "Your plan", where Plus is sold. */
  onOpenPlus: () => void;
}

/**
 * Web's "Colour" in Settings: the named colours, one tap each, "Your own", whose wheel saves from a
 * button, and the way to Plus without it.
 */
export function AppColourSetting({
  colour,
  hasPlus,
  busy,
  disabled,
  onChange,
  onOpenPlus,
}: AppColourSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [wheelOpen, setWheelOpen] = useState(false);
  /** The person's own colour while they try a named one, which is saved in its place. */
  const [kept, setKept] = useState<OwnColour | null>(null);
  const own = isOwnColour(colour) ? colour : null;
  const shown: AppColourChoice =
    hasPlus && (wheelOpen || own)
      ? "own"
      : isOwnColour(colour) || colour === null
        ? "mint"
        : colour;
  const pick = (next: AppColourChoice) => {
    setWheelOpen(next === "own");
    if (next !== "own") {
      setKept((before) => own ?? before);
      onChange(next === "mint" ? null : next);
    }
  };
  return (
    <View style={styles.root}>
      <OptionList
        label={APP_COLOUR.legend}
        hint={APP_COLOUR.note}
        options={APP_COLOUR_CHOICES.map((choice) => ({
          value: choice,
          label: APP_COLOUR_NAMES[choice],
          swatch: swatchOf(choice, theme.spacing["6"]),
          disabled: !hasPlus && choice !== "mint",
        }))}
        value={shown}
        busy={busy}
        disabled={disabled}
        testID="settings-colour-choice"
        onChange={pick}
      />
      {shown === "own" ? (
        <OwnColourPicker
          colour={colour}
          start={own ?? kept ?? colour}
          saving={busy}
          disabled={disabled}
          onSave={onChange}
        />
      ) : null}
      {hasPlus ? null : (
        <>
          <Text>{APP_COLOUR_PLUS_NOTE}</Text>
          <Button
            label={PLUS_PROMPT_LINK}
            variant="outline"
            size="sm"
            accessibilityRole="link"
            style={styles.link}
            testID="settings-colour-plus-link"
            onPress={onOpenPlus}
          />
        </>
      )}
    </View>
  );
}

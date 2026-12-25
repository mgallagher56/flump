import { isOwnColour } from "@flump/api-contract";
import type { AppColour, OwnColour } from "@flump/api-contract";
import { hueName, OWN_COLOUR } from "@flump/copy/ownColour";
import { appColours, MINT_SWATCH } from "@flump/tokens/app-colours";
import { wheelColour, wheelPoint } from "@flump/tokens/own-colour";
import type { WheelPoint } from "@flump/tokens/own-colour";
import { Button, ColourPicker } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { note, picker } from "./OwnColourPicker.styles";

export interface OwnColourPickerProps {
  /** The colour the app shows, or null for mint. */
  colour: AppColour | null;
  /** Where the wheel opens. */
  start: AppColour | null;
  saving: boolean;
  onSave: (colour: OwnColour) => void;
}

/** Where the wheel opens. A named colour is its sample. */
const startOf = (colour: AppColour | null): string => {
  if (colour === null) {
    return MINT_SWATCH[1];
  }
  return isOwnColour(colour) ? colour : appColours[colour].swatch[1];
};

/** Any colour for the app. Nothing is saved until the button is pressed. */
export const OwnColourPicker: FC<OwnColourPickerProps> = ({
  colour: shown,
  start,
  saving,
  onSave,
}) => {
  // Until it is moved, the wheel holds exactly the colour it opened on.
  const [moved, setMoved] = useState<WheelPoint | null>(null);
  const colour = moved ? wheelColour(moved) : startOf(start);
  // The button that saved keeps the keyboard's place, so it says "Saved" instead of switching off.
  const [sent, setSent] = useState<string | null>(null);
  const isShown = colour === shown;

  return (
    <div className={picker()}>
      <ColourPicker
        colour={colour}
        hueText={(hue) => `${hueName(hue)}, ${hue}`}
        labels={OWN_COLOUR}
        onChange={setMoved}
        point={moved ?? wheelPoint(colour)}
      />
      <p className={note()}>{OWN_COLOUR.note}</p>
      <Button
        disabled={isShown && sent !== colour}
        onClick={() => {
          if (isOwnColour(colour)) {
            setSent(colour);
            onSave(colour);
          }
        }}
        pending={saving}
        saved={isShown && sent === colour}
      >
        {OWN_COLOUR.save}
      </Button>
    </div>
  );
};

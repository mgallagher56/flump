import { isOwnColour } from "@flump/api-contract";
import type { AppColour, OwnColour } from "@flump/api-contract";
import { hueName, OWN_COLOUR } from "@flump/copy/ownColour";
import { appColours, MINT_SWATCH } from "@flump/tokens/app-colours";
import { wheelColour, wheelPoint } from "@flump/tokens/own-colour";
import { Button, ColourPicker } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { note, picker } from "./OwnColourPicker.styles";

export interface OwnColourPickerProps {
  /** The colour the app shows, or null for mint. The wheel opens on it. */
  colour: AppColour | null;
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
export const OwnColourPicker: FC<OwnColourPickerProps> = ({ colour: shown, saving, onSave }) => {
  const [point, setPoint] = useState(() => wheelPoint(startOf(shown)));
  // Until it is moved, the wheel holds exactly the colour it opened on.
  const [moved, setMoved] = useState(false);
  const colour = moved ? wheelColour(point) : startOf(shown);

  return (
    <div className={picker()}>
      <ColourPicker
        colour={colour}
        hueText={(hue) => `${hueName(hue)}, ${hue}`}
        labels={OWN_COLOUR}
        onChange={(next) => {
          setPoint(next);
          setMoved(true);
        }}
        point={point}
      />
      <p className={note()}>{OWN_COLOUR.note}</p>
      <Button
        disabled={colour === shown}
        onClick={() => {
          if (isOwnColour(colour)) {
            onSave(colour);
          }
        }}
        pending={saving}
      >
        {OWN_COLOUR.save}
      </Button>
    </div>
  );
};

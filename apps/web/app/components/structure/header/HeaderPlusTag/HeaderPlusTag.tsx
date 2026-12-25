import { APP_COLOUR } from "@flump/copy/appColours";
import type { FC } from "react";
import { plusTag } from "./HeaderPlusTag.styles";

interface HeaderPlusTagProps {
  /** The Personal and business switch stands between the logo and the tag. */
  besideSwitch?: boolean;
}

/** Beside the logo of somebody on Flump Plus. */
export const HeaderPlusTag: FC<HeaderPlusTagProps> = ({ besideSwitch = false }) => (
  <span className={plusTag({ besideSwitch })} data-testid="plus-tag" id="plus-tag">
    {APP_COLOUR.plusTag}
  </span>
);

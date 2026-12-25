import { PLUS_TAG } from "@flump/copy/plusTag";
import type { FC } from "react";
import { plusTag } from "./HeaderPlusTag.styles";

interface HeaderPlusTagProps {
  /** The Personal and business switch stands between the logo and the tag. */
  besideSwitch?: boolean;
}

/** Beside the logo of somebody on Flump Plus. */
export const HeaderPlusTag: FC<HeaderPlusTagProps> = ({ besideSwitch = false }) => (
  <span className={plusTag({ besideSwitch })} data-testid="plus-tag" id="plus-tag">
    {PLUS_TAG}
  </span>
);

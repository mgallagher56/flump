import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { disc, initial } from "./PersonMark.styles";

export interface PersonMarkProps {
  name: string;
  tone: ChartTone;
}

/** An example person's initial on their chart colour. Decoration: their name is always beside it. */
export const PersonMark: FC<PersonMarkProps> = ({ name, tone }) => (
  <span aria-hidden="true" className={cx(disc, chartTone({ tone }))}>
    <span className={initial}>{name.charAt(0)}</span>
  </span>
);

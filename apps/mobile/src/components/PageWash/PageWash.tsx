import { useId } from "react";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { svgId } from "../Icon/Icon.styles";
import { WASH_HEIGHT, WASH_STOPS } from "./PageWash.styles";
import type { WashTint } from "./PageWash.styles";

export interface PageWashProps {
  tint: WashTint;
}

/** The step's tint from the top of the page, gone by the middle. */
export function PageWash({ tint }: PageWashProps) {
  const theme = useTheme();
  const id = svgId(useId(), "setup-wash");
  return (
    <Svg width="100%" height={WASH_HEIGHT}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {WASH_STOPS.map(({ at, opacity }) => (
            <Stop key={at} offset={at} stopColor={theme.colors[tint]} stopOpacity={opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

import { wheelColour } from "@flump/tokens/own-colour";
import type { WheelPoint } from "@flump/tokens/own-colour";
import { memo, useId, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ColourWheel.styles";
import { useTouchPoint } from "./useTouchPoint";

const TURN = 360;
const WEDGE = 3;
/** Between these the colours blend evenly, as they do on the website. */
const STOP = 15;

/** A point of the unit circle: up is 0 degrees, and round to the right. */
const onRim = (degrees: number): string => {
  const angle = (degrees * Math.PI) / 180;
  return [Math.sin(angle), -Math.cos(angle)]
    .map((part) => Math.round(part * 10_000) / 10_000)
    .join(" ");
};

const STOPS = Array.from({ length: TURN / STOP + 1 }, (_, at) =>
  wheelColour({ hue: at * STOP, strength: 1 }),
);

const channel = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);

/** The colour at the rim, blended from the stops either side. */
function rimColour(hue: number): string {
  const at = Math.floor(hue / STOP);
  const [from = "", to = ""] = STOPS.slice(at, at + 2);
  const part = (hue % STOP) / STOP;
  const mixed = [1, 3, 5].map((place) =>
    Math.round(channel(from, place) * (1 - part) + channel(to, place) * part)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${mixed.join("")}`;
}

/** Each wedge runs under the next, and the last a little over the first, so no gap shows. */
const WEDGES = Array.from({ length: TURN / WEDGE }, (_, at) => at * WEDGE).map((hue) => ({
  hue,
  path: `M0 0L${onRim(hue - WEDGE / 2)}A1 1 0 0 1 ${onRim(hue + WEDGE * (hue < TURN - WEDGE ? 1 : 0.7))}Z`,
  colour: rimColour(hue),
}));
const MIDDLE = wheelColour({ hue: 0, strength: 0 });

interface ColourWheelDrawingProps {
  size: number;
}

/** Every colour round a wheel, fading to none in the middle. Decorative, and drawn once per size. */
export const ColourWheelDrawing = memo(function ColourWheelDrawing({
  size,
}: ColourWheelDrawingProps) {
  const fade = useId();
  return (
    <Svg width={size} height={size} viewBox="-1 -1 2 2">
      <Defs>
        <RadialGradient id={fade} cx="50%" cy="50%" r="50%">
          <Stop offset={0} stopColor={MIDDLE} stopOpacity={1} />
          <Stop offset={1} stopColor={MIDDLE} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {WEDGES.map(({ hue, path, colour }) => (
        <Path key={hue} d={path} fill={colour} />
      ))}
      <Circle r={1} fill={`url(#${fade})`} />
    </Svg>
  );
});

export interface ColourWheelProps {
  /** Across, in points. */
  size: number;
  /** Where the mark sits. */
  point: WheelPoint;
  /** The colour at the mark, "#rrggbb". */
  colour: string;
  onChange: (next: WheelPoint) => void;
}

/**
 * The wheel to press or drag on. A screen reader does not stop on it: the two sliders beside it do
 * the same.
 */
export function ColourWheel({ size, point, colour, onChange }: ColourWheelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const radius = size / 2;
  const touch = useTouchPoint((at) => {
    const x = at.x / radius - 1;
    const y = at.y / radius - 1;
    onChange({
      hue: Math.round((Math.atan2(x, -y) * 180) / Math.PI + TURN) % TURN,
      strength: Math.min(1, Math.hypot(x, y)),
    });
  });
  const angle = (point.hue * Math.PI) / 180;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="box-only"
      style={{ width: size, height: size }}
      testID="colour-wheel"
      {...touch}
    >
      <ColourWheelDrawing size={size} />
      <View
        testID="colour-wheel-mark"
        style={[
          styles.mark,
          {
            left: radius * (1 + point.strength * Math.sin(angle)),
            top: radius * (1 - point.strength * Math.cos(angle)),
          },
        ]}
      >
        {/* Inline: the colour is the one picked. */}
        <View style={[styles.markFill, { backgroundColor: colour }]} />
      </View>
    </View>
  );
}

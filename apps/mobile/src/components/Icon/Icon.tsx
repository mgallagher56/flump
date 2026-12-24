import { GLYPH_TRANSFORM, GLYPH_WEIGHTS } from "@flump/icons/forms";
import type { GlyphForm } from "@flump/icons/forms";
import { createContext, useContext, useId, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, G, Mask, Path, Rect } from "react-native-svg";
import { DIRECTION_SHAPES } from "../../navigation/directionShapes";
import type { DirectionIconName, IconName } from "../../navigation/navItems";
import { STAMP_GLYPHS } from "../../navigation/stampGlyphs";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { GradientDef } from "../TokenGradient/TokenGradient";
import {
  createStyles,
  ICON_SIZES,
  ICON_STROKE,
  MAX_ICON_SCALE,
  SMALL_STAMP_PAD,
  stampFor,
  svgId,
} from "./Icon.styles";
import type { IconColor, IconSize, IconStamp } from "./Icon.styles";

export interface IconProps {
  name: IconName;
  /**
   * Defaults to `md` (24 points), web's `Icon` default. A number of points is for a glyph inside
   * another component's frame.
   */
  size?: IconSize | number;
  /** Defaults to `secondary`. */
  color?: IconColor;
  /**
   * The redesign's small stamp (spec 3.4; web's W1 API): the glyph on a paper disc. Defaults to
   * `none`. A direction glyph never stamps (`stampFor`), nor does a glyph inside `PlainIcons`.
   */
  stamp?: IconStamp;
  /** False keeps the drawn size at large text, for a mark that shares its line with a label. */
  growWithText?: boolean;
  testID?: string;
}

const PlainIconsContext = createContext(false);

/**
 * Glyphs inside stay plain whatever stamp they ask for, and a stamp glyph draws its line form: a
 * filled primary button's glyph has no paper (spec 3.5) and is outlined, as web's (A2). `Button` wraps its primary variant in it.
 */
export function PlainIcons({ children }: { children: ReactNode }) {
  return <PlainIconsContext.Provider value={true}>{children}</PlainIconsContext.Provider>;
}

const ROUND = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

const isDirection = (name: IconName): name is DirectionIconName => name in DIRECTION_SHAPES;

export interface IconArtProps {
  name: IconName;
  /** The glyph's colour. */
  ink: string;
  /**
   * A stamp glyph's form (`@flump/icons/forms`): `solid` (the default, as web draws it in a seal,
   * a small stamp and inline) or `line`, inside a filled primary button (A2). A direction glyph is
   * always lucide's line shape.
   */
  form?: GlyphForm;
  /** The stroke of a direction glyph and of the line form; the solid form keeps its own weights. */
  lineWidth: number;
}

/**
 * The named glyph on the 24 grid, for an `Svg` or a `G` that places it. A stamp glyph draws from
 * `@flump/icons/native` as web's generated component does (`packages/icons/src/Glyph.ts`): in the
 * solid form, bodies filled and stems inked, details and holes cut out through a mask with a
 * `useId` id, and a slash inked over its own wider cut.
 */
export function IconArt({ name, ink, form = "solid", lineWidth }: IconArtProps) {
  const maskId = svgId(useId(), "glyph-cut");
  if (isDirection(name)) {
    return (
      <G fill="none" stroke={ink} strokeWidth={lineWidth} {...ROUND}>
        {DIRECTION_SHAPES[name].map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    );
  }
  const { parts } = STAMP_GLYPHS[name];
  if (form === "line") {
    return (
      <G transform={GLYPH_TRANSFORM} fill="none" stroke={ink} strokeWidth={lineWidth} {...ROUND}>
        {parts.map((part, i) => (
          // The parts are fixed data, so their order is their identity.
          <Path key={i} d={part.d} fill="none" />
        ))}
      </G>
    );
  }
  const inkParts: Array<ReactNode> = [];
  const cuts: Array<ReactNode> = [];
  const slashInk: Array<ReactNode> = [];
  parts.forEach(({ role, d, w }, i) => {
    if (role === "body") {
      inkParts.push(
        <Path
          key={i}
          d={d}
          fill={ink}
          stroke={ink}
          strokeWidth={GLYPH_WEIGHTS.body}
          strokeLinejoin="round"
        />,
      );
    } else if (role === "stem") {
      inkParts.push(
        <Path
          key={i}
          d={d}
          fill="none"
          stroke={ink}
          strokeWidth={w ?? GLYPH_WEIGHTS.stem}
          {...ROUND}
        />,
      );
    } else if (role === "detail") {
      cuts.push(
        <Path
          key={i}
          d={d}
          fill="none"
          stroke="black"
          strokeWidth={w ?? GLYPH_WEIGHTS.detail}
          {...ROUND}
        />,
      );
    } else if (role === "hole") {
      cuts.push(<Path key={i} d={d} fill="black" />);
    } else {
      cuts.push(
        <Path
          key={i}
          d={d}
          fill="none"
          stroke="black"
          strokeWidth={GLYPH_WEIGHTS.slashCut}
          {...ROUND}
        />,
      );
      slashInk.push(
        <Path
          key={i}
          d={d}
          fill="none"
          stroke={ink}
          strokeWidth={GLYPH_WEIGHTS.slashInk}
          {...ROUND}
        />,
      );
    }
  });
  const inked = <G transform={GLYPH_TRANSFORM}>{inkParts}</G>;
  if (cuts.length === 0) {
    return inked;
  }
  return (
    <G>
      <Defs>
        <Mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={24} height={24}>
          <Rect width={24} height={24} fill="white" />
          <G transform={GLYPH_TRANSFORM}>{cuts}</G>
        </Mask>
      </Defs>
      <G mask={`url(#${maskId})`}>{inked}</G>
      {slashInk.length > 0 ? <G transform={GLYPH_TRANSFORM}>{slashInk}</G> : null}
    </G>
  );
}

/**
 * One of the app's glyphs in a theme colour: a stamp glyph in its solid form (its line form inside
 * `PlainIcons`, a filled primary button), or a direction glyph. Always decorative: the control
 * or row it sits in carries the name, so the icon is hidden from screen readers. It grows with the
 * phone's text size, up to twice its size, so it stays in step with the label beside it.
 */
export function Icon({
  name,
  size = "md",
  color = "secondary",
  stamp = "none",
  growWithText = true,
  testID,
}: IconProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = useContext(PlainIconsContext);
  const gradientId = svgId(useId(), "stamp-disc");
  const points = typeof size === "number" ? size : ICON_SIZES[size];
  const textScale = useTextScale();
  const scale = growWithText ? Math.min(Math.max(textScale, 1), MAX_ICON_SCALE) : 1;
  const side = Math.round(points * scale);
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: "no-hide-descendants",
  } as const;

  if (plain || stampFor(name, stamp) === "none") {
    return (
      <View testID={testID} style={{ width: side, height: side }} {...hidden}>
        <Svg width={side} height={side} viewBox="0 0 24 24">
          <IconArt
            name={name}
            ink={styles.stroke[color]}
            form={plain ? "line" : "solid"}
            lineWidth={ICON_STROKE.plain}
          />
        </Svg>
      </View>
    );
  }

  const pad = side * SMALL_STAMP_PAD;
  const disc = side + 2 * pad;
  return (
    <View
      testID={testID}
      style={{
        width: disc,
        height: disc,
        margin: -pad,
        borderRadius: theme.radii.full,
        boxShadow: stamp === "hero" ? undefined : styles.smallStampShadow,
      }}
      {...hidden}
    >
      <Svg width={disc} height={disc}>
        {stamp === "hero" ? (
          <Circle
            cx={disc / 2}
            cy={disc / 2}
            r={(disc - styles.heroTint.strokeWidth) / 2}
            {...styles.heroTint}
          />
        ) : (
          <>
            <Defs>
              <GradientDef id={gradientId} gradient={styles.paper} />
            </Defs>
            <Circle cx={disc / 2} cy={disc / 2} r={disc / 2} fill={`url(#${gradientId})`} />
          </>
        )}
        <G transform={`translate(${pad} ${pad}) scale(${side / 24})`}>
          <IconArt name={name} ink={styles.stroke[color]} lineWidth={ICON_STROKE.stamped} />
        </G>
      </Svg>
    </View>
  );
}

import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { homeChartScene } from "@repo/ui/home-charts";
import type { HomeChartScene, SceneMark, SceneTone } from "@repo/ui/home-charts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { DrawIn } from "../DrawIn/DrawIn";
import { Text } from "../Text/Text";
import { createStyles, toneInk } from "./HomeChartDrawing.styles";

export interface HomeChartDrawingProps {
  figures: HomeChartFigures;
  /** The chart's name: it draws in the first time it is seen on a visit. Left out, it is complete. */
  drawOnce?: string;
  testID: string;
}

function Mark({ mark, theme }: { mark: SceneMark; theme: Theme }) {
  if (mark.shape === "text") {
    return (
      <SvgText
        x={mark.x}
        y={mark.y}
        fill={toneInk(theme, mark.tone)}
        fontSize={mark.size}
        fontWeight={mark.strong ? "600" : "400"}
        fontFeatureSettings="'tnum'"
        textAnchor={mark.anchor}
      >
        {mark.text}
      </SvgText>
    );
  }
  const paint = {
    fill: mark.fill ? toneInk(theme, mark.fill) : "none",
    fillOpacity: mark.fade,
    stroke: mark.stroke ? toneInk(theme, mark.stroke) : undefined,
    strokeWidth: mark.strokeWidth,
    strokeLinejoin: "round" as const,
    ...(mark.dotted && { strokeDasharray: "0 5", strokeLinecap: "round" as const }),
  };
  switch (mark.shape) {
    case "path":
      return <Path d={mark.d} {...paint} />;
    case "rect":
      return (
        <Rect
          x={mark.x}
          y={mark.y}
          width={mark.width}
          height={mark.height}
          rx={mark.radius}
          {...paint}
        />
      );
    case "circle":
      return <Circle cx={mark.cx} cy={mark.cy} r={mark.r} {...paint} />;
    case "line":
      return <Line x1={mark.x1} x2={mark.x2} y1={mark.y1} y2={mark.y2} {...paint} />;
  }
}

/** A scene's shapes, to go inside an `Svg`. */
export function SceneMarks({ scene }: { scene: HomeChartScene }) {
  const theme = useTheme();
  return scene.marks.map((mark, i) => (
    <Mark key={`${mark.shape}-${i}`} mark={mark} theme={theme} />
  ));
}

/** The small square beside a name, in the colour the chart draws it. */
export function ToneSwatch({
  tone,
  fade = 1,
  open = false,
}: {
  tone: SceneTone;
  fade?: number;
  /** A ring: the earlier of two dates. */
  open?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ink = toneInk(theme, tone);
  const hollow = open || tone === "leftOver";
  return (
    <View style={[styles.swatch, open ? styles.ring : null, { borderColor: ink }]}>
      {hollow ? null : (
        <View style={[styles.swatchFill, { backgroundColor: ink, opacity: fade }]} />
      )}
    </View>
  );
}

/** Bars rise from their line; everything else is drawn from left to right (UX C9). */
const RISING: ReadonlySet<HomeChartFigures["kind"]> = new Set(["bar", "ownAndOwe", "daysWorked"]);

/**
 * One of the charts on Home, drawn from the shapes web and the phone share, with its list and key.
 * Hidden from a screen reader by the figure around it: the title, the note and the table say the same.
 */
export function HomeChartDrawing({ figures, drawOnce, testID }: HomeChartDrawingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const largeText = useLargeText();
  const [width, setWidth] = useState(0);
  const scene = useMemo(
    () => (width > 0 ? homeChartScene(figures, { width, textScale }) : null),
    [figures, width, textScale],
  );
  return (
    <View
      style={scene?.beside ? styles.beside : styles.base}
      testID={testID}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {scene && scene.height > 0 ? (
        <View style={{ width: scene.width, height: scene.height }}>
          <DrawIn once={drawOnce} from={RISING.has(figures.kind) ? "bottom" : "left"}>
            <Svg width={scene.width} height={scene.height} testID={`${testID}-plot`}>
              <SceneMarks scene={scene} />
            </Svg>
          </DrawIn>
        </View>
      ) : null}
      {scene && scene.rows.length > 0 ? (
        <View style={[styles.rows, scene.beside ? styles.rowsBeside : null]}>
          {scene.rows.map(({ label, detail, tone }, i) => (
            <View key={`${label}-${i}`} style={styles.row}>
              {tone ? <ToneSwatch tone={tone} /> : null}
              <View
                style={[styles.rowWords, largeText ? styles.rowWordsLarge : null]}
                testID={`${testID}-row-${i}`}
              >
                <Text textStyle="body.sm" style={largeText ? null : styles.rowLabel}>
                  {label}
                </Text>
                <Text
                  textStyle="body.sm"
                  color="secondary"
                  tabular
                  style={[styles.rowDetail, largeText ? styles.rowDetailLarge : null]}
                >
                  {detail}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {scene && scene.key.length > 0 ? (
        <View style={styles.key}>
          {scene.key.map(({ label, ...swatch }) => (
            <View key={label} style={styles.keyItem}>
              <ToneSwatch {...swatch} />
              <Text textStyle="body.sm" color="secondary" tabular style={styles.keyWords}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

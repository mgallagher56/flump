import { exampleInCurrency } from "@flump/format";
import {
  DOCUMENT_GRID_WIDTH,
  documentDefinitions,
  documentEffects,
  documentRoleTokens,
  EXAMPLE_TAG,
  tornEdgePath,
} from "@repo/ui/illustration-data";
import type {
  DocumentPicture as DocumentPictureData,
  DocumentPiece,
  DocumentScene,
  DocumentShape,
} from "@repo/ui/illustration-data";
import { useId, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, {
  Circle,
  Defs,
  FeGaussianBlur,
  Filter,
  G,
  Path,
  Rect,
  Text as SvgText,
  TSpan,
} from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { svgId } from "../Icon/Icon.styles";
import {
  bleedBox,
  createStyles,
  pictureBox,
  roleColour,
  SHADOW_BLEED,
  SHADOW_FILTER_REGION,
} from "./DocumentPicture.styles";
import type { DocumentPictureSize } from "./DocumentPicture.styles";

export interface DocumentPictureProps {
  /** Which of the shared document pictures to draw (`@repo/ui/illustration-data`). */
  scene: DocumentScene;
  /** The widest it may grow: sm 280, md 320 (the default), lg 360, xl 400 points. */
  size?: DocumentPictureSize;
  /** The exact width of the picture's grid, in points, in place of `size`: for a caller that measured. */
  width?: number;
  testID?: string;
}

/** What every shape needs to draw itself: the theme's colours and the shadow filter's id. */
interface Paint {
  theme: Theme;
  shadowId: string;
}

const DASH = documentEffects.dash.join(" ");

function drawText(shape: Extract<DocumentShape, { kind: "text" }>, key: string, paint: Paint) {
  const lines = shape.lines.map(exampleInCurrency);
  const lineHeight = shape.lineHeight ?? Math.round(shape.size * 1.25);
  const fill = roleColour(paint.theme, documentRoleTokens.ink[shape.ink]);
  return (
    <SvgText
      key={key}
      x={shape.x}
      y={shape.y}
      fill={fill}
      fontSize={shape.size}
      fontWeight={String(shape.weight ?? 400)}
      textAnchor={shape.anchor ?? "start"}
      // Figures in the sample documents line up as on web (`numeric`: tabular numbers).
      fontFeatureSettings={shape.numeric ? "'tnum'" : undefined}
    >
      {shape.lines.length === 1
        ? lines[0]
        : lines.map((line, i) => (
            // Lines are fixed sample text, so their index is a stable key.
            <TSpan key={i} x={shape.x} dy={i === 0 ? 0 : lineHeight}>
              {line}
            </TSpan>
          ))}
    </SvgText>
  );
}

function drawTag(shape: Extract<DocumentShape, { kind: "tag" }>, key: string, paint: Paint) {
  const { width, height, size, text } = EXAMPLE_TAG;
  const x = shape.anchor === "end" ? shape.x - width : shape.x;
  const onCharcoal = shape.tone === "onCharcoal";
  const tag = documentEffects.tag;
  const colour = (token: Parameters<typeof roleColour>[1]) => roleColour(paint.theme, token);
  return (
    <G key={key}>
      <Rect
        x={x}
        y={shape.y}
        width={width}
        height={height}
        rx={height / 2}
        fill={onCharcoal ? "none" : colour(tag.fill)}
        stroke={onCharcoal ? colour(tag.onCharcoalInk) : colour(tag.edge)}
        strokeOpacity={onCharcoal ? tag.onCharcoalEdgeOpacity : undefined}
        strokeWidth={1}
      />
      <SvgText
        x={x + width / 2}
        y={shape.y + height / 2 + size * 0.35}
        fill={onCharcoal ? colour(tag.onCharcoalInk) : colour(tag.ink)}
        fontSize={size}
        fontWeight="600"
        textAnchor="middle"
      >
        {text}
      </SvgText>
    </G>
  );
}

function drawPiece(piece: DocumentPiece, key: string, paint: Paint) {
  const { width, height, rx = 6 } = piece;
  const body = roleColour(paint.theme, documentRoleTokens.surface[piece.surface]);
  const edge = piece.edge ? roleColour(paint.theme, documentRoleTokens.stroke.edge) : undefined;
  const shadow = documentEffects.shadow;
  return (
    <G
      key={key}
      transform={`translate(${piece.x} ${piece.y}) rotate(${piece.rotate} ${width / 2} ${height / 2})`}
    >
      {piece.shadow && !piece.bare ? (
        <Rect
          x={shadow.inset}
          y={shadow.offsetY}
          width={width - shadow.inset * 2}
          height={height}
          rx={rx}
          fill={roleColour(paint.theme, shadow.token)}
          fillOpacity={shadow.opacity[paint.theme.scheme]}
          filter={`url(#${paint.shadowId})`}
        />
      ) : null}
      {piece.bare ? null : (
        <>
          <Rect
            width={width}
            height={height}
            rx={rx}
            fill={body}
            stroke={edge}
            strokeWidth={edge ? 1 : undefined}
          />
          {piece.torn ? <Path d={tornEdgePath(width, height)} fill={body} /> : null}
        </>
      )}
      {drawShapes(piece.shapes, paint)}
    </G>
  );
}

/** The paint props a rect or path takes. */
interface ShapePaint {
  fill: string;
  stroke: string | undefined;
  strokeOpacity: number | undefined;
  strokeDasharray: string | undefined;
  strokeLinecap: "round" | undefined;
  strokeLinejoin: "round" | undefined;
  opacity: number | undefined;
}

/** A filled or stroked shape's paint, from its roles (`onCharcoal` lines at half strength). */
function shapePaint(
  shape: Extract<DocumentShape, { kind: "rect" | "path" }>,
  paint: Paint,
): ShapePaint {
  const t = documentRoleTokens;
  return {
    fill: shape.fill ? roleColour(paint.theme, t.fill[shape.fill]) : "none",
    stroke: shape.stroke ? roleColour(paint.theme, t.stroke[shape.stroke]) : undefined,
    strokeOpacity:
      shape.stroke === "onCharcoal" ? documentEffects.onCharcoalStrokeOpacity : undefined,
    strokeDasharray: shape.dashed ? DASH : undefined,
    strokeLinecap: shape.fill ? undefined : "round",
    strokeLinejoin: shape.fill ? undefined : "round",
    opacity: shape.opacity,
  };
}

function drawShape(shape: DocumentShape, key: string, paint: Paint): ReactNode {
  switch (shape.kind) {
    case "piece":
      return drawPiece(shape, key, paint);
    case "text":
      return drawText(shape, key, paint);
    case "tag":
      return drawTag(shape, key, paint);
    case "rect":
      return (
        <Rect
          key={key}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.rx}
          {...shapePaint(shape, paint)}
        />
      );
    case "circle":
      return (
        <Circle
          key={key}
          cx={shape.cx}
          cy={shape.cy}
          r={shape.r}
          fill={roleColour(paint.theme, documentRoleTokens.fill[shape.fill])}
          opacity={shape.opacity}
        />
      );
    case "path":
      return (
        <Path key={key} d={shape.d} strokeWidth={shape.strokeWidth} {...shapePaint(shape, paint)} />
      );
  }
}

/** Draws a shape list in order: later shapes sit on top, as web's `DocumentShapeList`. */
function drawShapes(shapes: ReadonlyArray<DocumentShape>, paint: Paint): ReactNode {
  return shapes.map((shape, i) => drawShape(shape, String(i), paint));
}

/**
 * A document picture (app redesign A11, A12; STYLE-GUIDE 8.3, IL4): web's `DocumentIllustration`
 * drawn with react-native-svg from the same shape lists (`@repo/ui/illustration-data`, CROSS-PLATFORM
 * X2), in the theme's colours. Decorative: hidden from screen readers, the words beside it carry the
 * meaning. It fills the width it is given up to its size and keeps its shape, so the whole picture
 * always shows; the pieces' soft shadows hang over the box, as on web (SHADOW_BLEED). It never moves.
 *
 * Native drawing from the shared picture data is the owner's choice (Q7, 4 Dec 2026).
 */
export function DocumentPicture({ scene, ...props }: DocumentPictureProps) {
  return <DocumentDrawing picture={documentDefinitions[scene]} {...props} />;
}

export function DocumentDrawing({
  picture,
  size = "md",
  width,
  testID,
}: Omit<DocumentPictureProps, "scene"> & {
  picture: Pick<DocumentPictureData, "height" | "pieces">;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const shadowId = svgId(useId(), "doc-shadow");
  const paint = { theme, shadowId };
  return (
    <View
      testID={testID}
      style={[styles.base, pictureBox(picture.height, size, width)]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={bleedBox(picture.height)}>
        <Svg
          width="100%"
          height="100%"
          viewBox={`${-SHADOW_BLEED} ${-SHADOW_BLEED} ${DOCUMENT_GRID_WIDTH + SHADOW_BLEED * 2} ${
            picture.height + SHADOW_BLEED * 2
          }`}
          preserveAspectRatio="xMidYMid meet"
        >
          <Defs>
            <Filter id={shadowId} {...SHADOW_FILTER_REGION}>
              <FeGaussianBlur stdDeviation={documentEffects.shadow.blur} />
            </Filter>
          </Defs>
          {drawShapes(picture.pieces, paint)}
        </Svg>
      </View>
    </View>
  );
}

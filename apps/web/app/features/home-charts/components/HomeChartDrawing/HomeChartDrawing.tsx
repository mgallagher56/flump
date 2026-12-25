import type { HomeChartTable } from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { CHART_BAR_CURSOR, CHART_LINE_CURSOR, ChartTooltipContent } from "@repo/ui";
import { homeChartScene, sceneHitAt } from "@repo/ui/home-charts";
import type { HomeChartScene, SceneHit, SceneMark, SceneTone } from "@repo/ui/home-charts";
import { sceneColor } from "@repo/ui/home-charts/color";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FC, PointerEvent } from "react";
import {
  drawingKey,
  drawingKeyItem,
  drawingLayout,
  drawingRow,
  drawingRowDetail,
  drawingRowLabel,
  drawingRows,
  drawingSvg,
  drawingTooltip,
  swatchSvg,
} from "./HomeChartDrawing.styles";

export interface HomeChartDrawingProps {
  figures: HomeChartFigures;
  /** The chart's own table: a tooltip reads out one of its rows. */
  table: HomeChartTable;
}

const USUAL_ROOT_SIZE = 16;
/** Used until the page has laid the chart out. */
const USUAL_WIDTH = 480;
const TOOLTIP_WIDTH = 240;
const TOOLTIP_GAP = 12;
const SWATCH = 12;

interface MarkProps {
  mark: SceneMark;
}

const Mark: FC<MarkProps> = ({ mark }) => {
  if (mark.shape === "text") {
    return (
      <text
        fill={sceneColor(mark.tone)}
        fontSize={mark.size}
        fontWeight={mark.strong ? 600 : 400}
        textAnchor={mark.anchor}
        x={mark.x}
        y={mark.y}
      >
        {mark.text}
      </text>
    );
  }
  const paint = {
    fill: mark.fill ? sceneColor(mark.fill) : "none",
    fillOpacity: mark.fade,
    stroke: mark.stroke ? sceneColor(mark.stroke) : undefined,
    strokeWidth: mark.strokeWidth,
    strokeLinejoin: "round" as const,
    ...(mark.dotted && { strokeDasharray: "0 5", strokeLinecap: "round" as const }),
  };
  switch (mark.shape) {
    case "path":
      return <path d={mark.d} {...paint} />;
    case "rect":
      return (
        <rect
          height={mark.height}
          rx={mark.radius}
          width={mark.width}
          x={mark.x}
          y={mark.y}
          {...paint}
        />
      );
    case "circle":
      return <circle cx={mark.cx} cy={mark.cy} r={mark.r} {...paint} />;
    case "line":
      return <line x1={mark.x1} x2={mark.x2} y1={mark.y1} y2={mark.y2} {...paint} />;
  }
};

/** The scale and what sits behind the marks, there from the start while the marks draw in. */
const isBehind = (mark: SceneMark): boolean =>
  (mark.shape === "line" && (mark.stroke === "grid" || mark.stroke === "baseline")) ||
  (mark.shape === "rect" && mark.fill === "card");

export interface SceneMarksProps {
  scene: HomeChartScene;
  /** Bars rise and everything else is drawn from left to right, once (UX C9). */
  rises?: boolean;
}

/** A scene's shapes, to go inside an `svg`. */
export const SceneMarks: FC<SceneMarksProps> = ({ scene, rises = false }) => {
  const keyed = scene.marks.map((mark, i) => ({ mark, key: `${mark.shape}-${i}` }));
  const draw = (list: typeof keyed) => list.map(({ mark, key }) => <Mark key={key} mark={mark} />);
  return (
    <>
      {draw(keyed.filter(({ mark }) => isBehind(mark)))}
      <g {...(rises ? { "data-draws-up": "" } : { "data-draws-across": "" })}>
        {draw(keyed.filter(({ mark }) => !isBehind(mark) && mark.shape !== "text"))}
      </g>
      {draw(keyed.filter(({ mark }) => mark.shape === "text"))}
    </>
  );
};

export interface ToneSwatchProps {
  tone: SceneTone;
  fade?: number;
  /** A ring: the earlier of two dates. */
  open?: boolean;
}

/** The small square beside a name, in the colour the chart draws it. */
export const ToneSwatch: FC<ToneSwatchProps> = ({ tone, fade, open = false }) => {
  const hollow = open || tone === "leftOver";
  return (
    <svg
      aria-hidden="true"
      className={swatchSvg()}
      focusable="false"
      height={SWATCH}
      viewBox={`0 0 ${SWATCH} ${SWATCH}`}
      width={SWATCH}
    >
      <rect
        fill={hollow ? "none" : sceneColor(tone)}
        fillOpacity={fade}
        height={SWATCH - 2}
        rx={open ? SWATCH / 2 : 3}
        stroke={hollow ? sceneColor(open ? tone : "other") : sceneColor(tone)}
        strokeWidth="1.5"
        width={SWATCH - 2}
        x="1"
        y="1"
      />
    </svg>
  );
};

const RISING: ReadonlySet<HomeChartFigures["kind"]> = new Set(["bar", "ownAndOwe", "daysWorked"]);

const useRoom = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: USUAL_WIDTH, textScale: 1 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const measure = () => {
      const width = element.clientWidth || USUAL_WIDTH;
      const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const textScale = root / USUAL_ROOT_SIZE || 1;
      setRoom((was) =>
        was.width === width && was.textScale === textScale ? was : { width, textScale },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    // Larger text makes the page taller even where this chart's own box stays the same size.
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);
  return { ref, room };
};

/**
 * One of the charts on Home, drawn from the shapes web and the phone share, with its list and key.
 * Pointing at a part reads out that row of the chart's table (UX C12). Hidden from assistive tech by
 * `ChartFigure`: the title, the note and the table say the same.
 */
export const HomeChartDrawing: FC<HomeChartDrawingProps> = ({ figures, table }) => {
  const { ref, room } = useRoom();
  const [hit, setHit] = useState<SceneHit | null>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const isReadingOut = hit !== null;
  // A finger lifting leaves the figures up to be read; a press anywhere else puts them away.
  useEffect(() => {
    if (!isReadingOut) {
      return;
    }
    const putAway = ({ target }: Event) => {
      if (!(target instanceof Node && drawing.current?.contains(target))) {
        setHit(null);
      }
    };
    document.addEventListener("pointerdown", putAway);
    return () => document.removeEventListener("pointerdown", putAway);
  }, [isReadingOut]);
  const scene = homeChartScene(figures, room);
  if (!scene) {
    return null;
  }
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setHit(sceneHitAt(scene, event.clientX - box.left, event.clientY - box.top));
  };
  const row = hit ? table.rows[hit.row] : undefined;
  const right = hit ? hit.x + hit.width + TOOLTIP_GAP : 0;
  const tooltipX =
    hit && right + TOOLTIP_WIDTH > scene.width
      ? Math.max(0, hit.x - TOOLTIP_GAP - TOOLTIP_WIDTH)
      : right;
  // A Line chart's table goes on past its key, with the kinds that have no line.
  const keyed = figures.kind === "line" || scene.key.length === table.columns.length - 1;
  const middle = hit ? hit.x + hit.width / 2 : 0;
  return (
    <div className={drawingLayout({ beside: scene.beside })} ref={ref}>
      {scene.height > 0 ? (
        <svg
          aria-hidden="true"
          className={drawingSvg()}
          height={scene.height}
          ref={drawing}
          viewBox={`0 0 ${scene.width} ${scene.height}`}
          width={scene.width}
          onPointerDown={point}
          onPointerLeave={({ pointerType }) => {
            if (pointerType !== "touch") {
              setHit(null);
            }
          }}
          onPointerMove={point}
        >
          {hit && scene.cursor === "band" ? (
            <rect
              height={hit.height}
              width={hit.width}
              x={hit.x}
              y={hit.y}
              {...CHART_BAR_CURSOR}
              fillOpacity={0.5}
            />
          ) : null}
          {hit && scene.cursor === "line" ? (
            <line
              x1={middle}
              x2={middle}
              y1={hit.y}
              y2={hit.y + hit.height}
              {...CHART_LINE_CURSOR}
            />
          ) : null}
          <rect fill="transparent" height={scene.height} width={scene.width} />
          <SceneMarks rises={RISING.has(figures.kind)} scene={scene} />
          {hit && row ? (
            <foreignObject
              className={drawingTooltip()}
              height="1"
              width={TOOLTIP_WIDTH}
              x={tooltipX}
              y={Math.max(0, Math.min(hit.y, scene.height - 90))}
            >
              <ChartTooltipContent
                id="home-chart-tooltip"
                rows={row.cells.slice(1).map((cell, i) => {
                  const tone = keyed ? scene.key[i]?.tone : undefined;
                  return {
                    id: `${i}`,
                    label: table.columns[i + 1]?.label ?? "",
                    color: tone && sceneColor(tone),
                    swatch: "area",
                    value: null,
                    formattedValue: cell.text,
                  };
                })}
                title={row.cells[0]?.text}
              />
            </foreignObject>
          ) : null}
        </svg>
      ) : null}
      {scene.rows.length > 0 ? (
        <ul className={drawingRows()}>
          {scene.rows.map(({ label, detail, tone }, i) => (
            <li className={drawingRow()} key={`${label}-${i}`}>
              {tone ? <ToneSwatch tone={tone} /> : null}
              <span className={drawingRowLabel()}>{label}</span>
              <span className={drawingRowDetail()}>{detail}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {scene.key.length > 0 ? (
        <ul className={drawingKey()}>
          {scene.key.map(({ label, ...swatch }) => (
            <li className={drawingKeyItem()} key={label}>
              <ToneSwatch {...swatch} />
              {label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

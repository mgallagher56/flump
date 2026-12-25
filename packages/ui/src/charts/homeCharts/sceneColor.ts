import { chartColor } from "../chartColor";
import { CHART_INK } from "../chartInk";
import type { SceneTone } from "./scene";

const INK = {
  card: CHART_INK.surface,
  subtle: CHART_INK.subtle,
  text: CHART_INK.text,
  muted: CHART_INK.axisText,
  leftOver: "none",
} as const;

const isInk = (tone: SceneTone): tone is keyof typeof INK => Object.hasOwn(INK, tone);

/** A drawing's colour on the web, which follows the theme. */
export const sceneColor = (tone: SceneTone): string => (isInk(tone) ? INK[tone] : chartColor(tone));

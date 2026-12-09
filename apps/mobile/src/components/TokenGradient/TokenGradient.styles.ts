import type { GradientKey } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The material gradients a component can lay over its face (packages/tokens native theme). */
export type TokenGradientName = GradientKey;

/** Four places, and never -0 (CSS 180deg runs from exactly the top). */
const round = (n: number): number => Math.round(n * 10_000) / 10_000 + 0;

/**
 * A CSS gradient angle as the start and end of a react-native-svg `LinearGradient`, in fractions
 * of the box (`objectBoundingBox`): 0 runs bottom to top, 90 left to right, 180 top to bottom. The
 * line runs through the centre and is as long as CSS makes it, so its ends meet the corners.
 */
type LinearPoints = { x1: number; y1: number; x2: number; y2: number };

export function linearPoints(angle: number): LinearPoints {
  const radians = (angle * Math.PI) / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const half = (Math.abs(dx) + Math.abs(dy)) / 2;
  return {
    x1: round(0.5 - dx * half),
    y1: round(0.5 - dy * half),
    x2: round(0.5 + dx * half),
    y2: round(0.5 + dy * half),
  };
}

const RGBA = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/;

/**
 * A token stop's colour as react-native-svg's `stopColor` and `stopOpacity`. The library drops a
 * stop colour's own alpha and takes the opacity alone, so an rgba stop is split into its hex
 * colour and its alpha.
 */
type StopPaint = { stopColor: string; stopOpacity: number };

export function stopPaint(color: string): StopPaint {
  const m = RGBA.exec(color);
  if (!m) {
    return { stopColor: color, stopOpacity: 1 };
  }
  const hex = [m[1], m[2], m[3]].map((c) => Number(c).toString(16).padStart(2, "0")).join("");
  return { stopColor: `#${hex}`, stopOpacity: Number(m[4]) };
}

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    /** Fills the parent's padding box; the radius given clips the layer to the parent's corners. */
    layer: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden" },
  });

import { lazy } from "react";
import type { FC } from "react";
import type { BreathingRoomTargetProps } from "./BreathingRoomTarget";

/**
 * The person's own target, in a file of its own: fetched only by someone whose Budget page shows
 * it, so it adds nothing to the page's first load for anyone else (G11). If the file can't be
 * fetched, the page goes without it.
 */
const Nothing = () => null;

export const LazyBreathingRoomTarget = lazy<FC<BreathingRoomTargetProps>>(async () => {
  try {
    const module = await import("./BreathingRoomTarget");
    return { default: module.BreathingRoomTarget };
  } catch {
    return { default: Nothing };
  }
});

/** What the closed section's summary says of it. */
export const LazyBreathingRoomTargetSummary = lazy<FC<{ months: number }>>(async () => {
  try {
    const module = await import("./BreathingRoomTarget");
    return { default: module.BreathingRoomTargetSummary };
  } catch {
    return { default: Nothing };
  }
});

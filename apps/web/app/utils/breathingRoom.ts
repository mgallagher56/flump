/**
 * "Breathing room" wording (owner ruling 15 November 2026, STYLE-GUIDE 12.6). The figure itself is
 * the engine's `monthsOfCover` (identifiers keep that name); this file only words it. Nothing here
 * works a figure out.
 */

import {
  describeBreathingRoom as describeWording,
  formatBreathingRoomFigure,
  breathingRoomPhrase as phrase,
} from "@flump/finance-engine";
import type { BreathingRoomWording } from "@flump/finance-engine";

export const BREATHING_ROOM_LABEL = "Breathing room";
export const BREATHING_ROOM_DESCRIPTION = "How long your savings would cover the essentials.";
/** Behind the info tip, never in the description. */
export const BREATHING_ROOM_DETAIL =
  "Savings means the accounts you can draw on: your current, savings and investment accounts. The essentials are your essential spending and minimum debt payments.";
export const MONEY_TO_DRAW_ON_LABEL = "Money to draw on";
/** The estimate's second line: essential spending a month, less any spending reduction. */
export const SPENDING_A_MONTH_LABEL = "Essential spending a month";
/**
 * The same line when the person keeps some income (Breathing room's choices): essential spending
 * less that income, less any spending reduction, is what is drawn from savings.
 */
export const DRAWN_A_MONTH_LABEL = "Drawn from savings a month";

export type { BreathingRoomWording } from "@flump/finance-engine";

/**
 * "4.5 months", "1 month", "1 year 1 month", "10+ years". The wording lives in the engine
 * (`breathing-room-wording.ts`) so web, marketing and AI text read the same.
 */
export const formatMonthsOfCover = (months: number): string => formatBreathingRoomFigure(months);

/** The lead-in and the figure, for a result block: "About" and "1 year 1 month". */
export const describeBreathingRoom = (months: number): BreathingRoomWording =>
  describeWording(months) ?? { leadIn: "About", figure: formatBreathingRoomFigure(months) };

/** One phrase for a sentence or a line: "about 1.5 months", "about 1 year", "more than 10 years". */
export const breathingRoomPhrase = (months: number): string => phrase(months);

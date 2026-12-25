/**
 * The device the words name: "this phone", "this iPad" or "this device". The phone app is one app
 * for phones and tablets (11 December 2026), so copy that names the device reads it from here
 * rather than saying "phone". The noun is worked out once from the device as the app starts
 * (`src/device/deviceNoun.ts`, called by `app/_layout.tsx`); wherever nothing sets it (web, and
 * before the app starts), it is "phone". This file imports nothing from React Native for that
 * reason.
 */

import { currencySymbol } from "@flump/format";

/** What the person calls the device in their hand. */
export type DeviceNoun = "phone" | "iPad" | "device";

let current: DeviceNoun = "phone";

/** Sets the device's noun. Called once, as the app starts, and by tests. */
export function setDeviceNoun(noun: DeviceNoun): void {
  current = noun;
}

/** "phone", "iPad" or "device", mid-sentence. */
export const deviceNoun = (): DeviceNoun => current;

/** "this phone", mid-sentence. */
export const thisDevice = (): string => `this ${current}`;

/** "This phone", starting a sentence or a label. */
export const thisDeviceStart = (): string => `This ${current}`;

/** Drawn in place of a hidden figure that is not money, such as a number of months (phone). */
export const FIGURE_MASK = "••••";

/** Drawn in place of an amount while amounts are hidden (phone). */
export const amountMask = (): string => `${currencySymbol()}${FIGURE_MASK}`;

/** "your phone's", mid-sentence. */
export const yourDevices = (): string => `your ${current}'s`;

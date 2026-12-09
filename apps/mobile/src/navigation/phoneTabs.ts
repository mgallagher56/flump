import { DEFAULT_PHONE_TABS, PHONE_TAB_KEYS, resolvePhoneTabs } from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import type { Href } from "expo-router";
import { useMemo } from "react";
import { useProfile } from "../data/profile";
import { HOME_TAB_ITEM, MORE_TAB_ITEM, PHONE_TAB_ITEMS, TABS } from "./navItems";
import type { TabItem } from "./navItems";
import { isPageEnabled } from "./pageSwitches";
import { useShell } from "./shell";

const TAB_ITEMS_BY_KEY: Readonly<Record<PhoneTabKey, TabItem>> = PHONE_TAB_ITEMS;

/** Every tab route registered under `app/(app)/(tabs)/`, in a fixed order. */
export const ALL_TAB_ROUTES: ReadonlyArray<TabItem> = [
  HOME_TAB_ITEM,
  ...PHONE_TAB_KEYS.map((key) => TAB_ITEMS_BY_KEY[key]),
  MORE_TAB_ITEM,
];

/** The Expo Router path for each middle phone tab key. */
export const TAB_PATH_FOR_KEY: Readonly<Record<PhoneTabKey, Href>> = {
  accounts: "/accounts",
  budget: "/budget",
  takeHome: "/pay",
  tax: "/tax",
  savings: "/savings",
  pension: "/pension",
  retirement: "/retirement",
  debt: "/debt",
  mortgage: "/mortgage",
};

/** Whether a phone tab's page is switched on. Take-home pay is always on. */
export function isPhoneTabEnabled(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: PhoneTabKey,
): boolean {
  return key === "takeHome" || isPageEnabled(enabledPages, key);
}

/** A phone tab's short English label, as the bar shows it ("Pay", "Tax", "Debt"). */
export function phoneTabLabel(key: PhoneTabKey): string {
  return TAB_ITEMS_BY_KEY[key].label;
}

/**
 * The three middle tab keys for a profile, via the contract's `resolvePhoneTabs`. With no profile
 * (loading or not cached yet), returns the default three.
 */
export function resolveMobilePhoneTabs(
  profile:
    | {
        readonly phoneTabs?: ReadonlyArray<string> | null;
        readonly enabledPages?: ReadonlyArray<string> | null;
      }
    | null
    | undefined,
): Array<PhoneTabKey> {
  if (!profile) {
    return [...DEFAULT_PHONE_TABS];
  }
  return resolvePhoneTabs(profile.phoneTabs, (key) => isPhoneTabEnabled(profile.enabledPages, key));
}

/**
 * The five tab bar items (Home, the three middle tabs, More). Returns `TABS` itself for the
 * default three so the bar keeps its item reference and skips re-measuring.
 */
export function tabItemsFor(middleKeys: ReadonlyArray<PhoneTabKey>): ReadonlyArray<TabItem> {
  if (
    middleKeys.length === DEFAULT_PHONE_TABS.length &&
    middleKeys.every((key, index) => key === DEFAULT_PHONE_TABS[index])
  ) {
    return TABS;
  }
  return [HOME_TAB_ITEM, ...middleKeys.map((key) => TAB_ITEMS_BY_KEY[key]), MORE_TAB_ITEM];
}

/** The saved pick as three distinct known keys (gaps filled from the defaults). */
export function pickOf(phoneTabs: ReadonlyArray<string> | null | undefined): Array<PhoneTabKey> {
  return resolvePhoneTabs(phoneTabs, () => true);
}

/** Puts `key` in `slot`. A key already in another slot swaps with the one it replaces. */
export function placePhoneTab(
  pick: ReadonlyArray<PhoneTabKey>,
  slot: number,
  key: PhoneTabKey,
): Array<PhoneTabKey> {
  const next = [...pick];
  const current = next[slot];
  if (current === undefined) {
    return next;
  }
  const other = next.indexOf(key);
  if (other !== -1) {
    next[other] = current;
  }
  next[slot] = key;
  return next;
}

/**
 * The signed-in phone bar's resolved middle tabs, tab bar items, active key set and profile query.
 * Offline, `useProfile({ enabled: false })` reads the sealed profile restored into the query cache.
 */
export function usePhoneTabs() {
  const shell = useShell();
  const profile = useProfile({ enabled: !shell.offline });
  const [first, second, third] = resolveMobilePhoneTabs(profile.data);
  const middleKeys = useMemo<ReadonlyArray<PhoneTabKey>>(
    () => (first && second && third ? [first, second, third] : DEFAULT_PHONE_TABS),
    [first, second, third],
  );
  const items = useMemo(() => tabItemsFor(middleKeys), [middleKeys]);
  const activeKeys = useMemo<ReadonlySet<PhoneTabKey>>(() => new Set(middleKeys), [middleKeys]);
  return { middleKeys, items, activeKeys, profile };
}

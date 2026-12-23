import { Platform } from "react-native";

/** A sheet over the page. */
export interface OpenSheet {
  /** Undefined while it must stay: something typed in it, or a save on its way. */
  close: (() => void) | undefined;
  /** Set while iOS slides it away; runs out should the phone never say it has gone. */
  leaving?: ReturnType<typeof setTimeout> | undefined;
}

/** Every sheet that is up or on its way down, the lowest first. */
const open: Array<OpenSheet> = [];
let waiting: { sheet: OpenSheet; done: () => void } | undefined;

/** Longer than any sheet takes to slide away. */
const LONGEST_MS = 1000;

function remove(sheet: OpenSheet): void {
  clearTimeout(sheet.leaving);
  sheet.leaving = undefined;
  if (open.includes(sheet)) {
    open.splice(open.indexOf(sheet), 1);
  }
  if (waiting?.sheet === sheet) {
    const { done } = waiting;
    waiting = undefined;
    done();
  }
}

/** iOS says a sheet has gone (`onDismiss`). One shown again meanwhile is still up. */
export function sheetGone(sheet: OpenSheet): void {
  if (sheet.leaving !== undefined) {
    remove(sheet);
  }
}

/** Call when a sheet is shown; what it returns, when it is no longer. */
export function sheetUp(sheet: OpenSheet): () => void {
  clearTimeout(sheet.leaving);
  sheet.leaving = undefined;
  if (!open.includes(sheet)) {
    open.push(sheet);
  }
  return () => {
    // Android takes a sheet away at once and has no call to say so.
    if (Platform.OS === "ios") {
      sheet.leaving = setTimeout(() => remove(sheet), LONGEST_MS);
    } else {
      remove(sheet);
    }
  };
}

/** True while a sheet is over the page, but not one already on its way down. */
export const isSheetUp = () => open.some((sheet) => sheet.leaving === undefined);

/** True while a link waits for a sheet to go. */
export const isLinkWaiting = () => waiting !== undefined;

async function closeFromTheTop(): Promise<void> {
  const top = open.at(-1);
  if (top) {
    await new Promise<void>((done) => {
      waiting = { sheet: top, done };
      if (top.leaving === undefined) {
        top.close?.();
      }
    });
    await closeFromTheTop();
  }
}

let last: Promise<void> = Promise.resolve();
let newest = 0;

/**
 * Closes the sheets over the page before a link or a reminder opens another: a sheet is a native
 * window above every page, so the page would open out of sight beneath it. The top one goes first,
 * and each has gone before the next is asked: iOS takes down only the upper of two asked together,
 * and cannot raise the new page's own sheet while an old one is up or going. One that must stay is
 * waited for, so the page opens once the person is done with it.
 *
 * True when the page may open; false when a later link took its place while it waited.
 */
export async function closeOpenSheets(): Promise<boolean> {
  newest += 1;
  const mine = newest;
  last = last.then(closeFromTheTop, closeFromTheTop);
  await last;
  return mine === newest;
}

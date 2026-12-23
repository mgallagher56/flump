import { Platform } from "react-native";

/** A sheet that is up. `close` is undefined while it must stay: something typed, or a save on its way. */
export interface OpenSheet {
  close: (() => void) | undefined;
}

/** Every sheet that is up, the lowest first. */
const open: Array<OpenSheet> = [];
let waiting: { sheet: OpenSheet; done: () => void } | undefined;

/** Longer than any sheet takes to go, for one that refused to close or never says it has gone. */
const LONGEST_MS = 1000;

/** The phone says this sheet has gone. */
export function sheetGone(sheet: OpenSheet): void {
  if (waiting?.sheet === sheet) {
    waiting.done();
  }
}

/** Call when a sheet is shown; what it returns, when it is no longer. */
export function sheetUp(sheet: OpenSheet): () => void {
  open.push(sheet);
  return () => {
    open.splice(open.indexOf(sheet), 1);
    // iOS slides it away first and then says so (`onDismiss`); Android has no such call.
    if (Platform.OS !== "ios") {
      sheetGone(sheet);
    }
  };
}

function closeOne(sheet: OpenSheet, close: () => void): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      waiting = undefined;
      resolve();
    };
    const timer = setTimeout(done, LONGEST_MS);
    waiting = { sheet, done };
    close();
  });
}

async function closeFromTheTop(): Promise<void> {
  const top = open.at(-1);
  if (top?.close) {
    await closeOne(top, top.close);
    if (!open.includes(top)) {
      await closeFromTheTop();
    }
  }
}

let last: Promise<void> = Promise.resolve();

/**
 * Closes the sheets that are up before a link or a reminder opens a page: a sheet is a native
 * window above every page, so the page would open out of sight beneath it. The top one goes first,
 * and each has gone before the next is asked: iOS takes down only the upper of two asked together,
 * and cannot raise the new page's own sheet while an old one is going. One that must stay keeps
 * those under it as well. Two links in a row take turns.
 */
export function closeOpenSheets(): Promise<void> {
  last = last.then(closeFromTheTop, closeFromTheTop);
  return last;
}

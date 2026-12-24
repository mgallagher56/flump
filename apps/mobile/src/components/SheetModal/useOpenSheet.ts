import { useEffect, useRef } from "react";
import { sheetGone, sheetUp } from "./openSheets";
import type { OpenSheet } from "./openSheets";

/** Lets a link close this sheet through `close` while it is up. Returns what to call once it has gone. */
export function useOpenSheet(visible: boolean, close: (() => void) | undefined): () => void {
  const sheet = useRef<OpenSheet>({ close: undefined });
  useEffect(() => {
    const it = sheet.current;
    it.close = close;
    // Let go of with the page it belongs to, however long the sheet takes to slide away.
    return () => {
      it.close = undefined;
    };
  }, [close]);
  useEffect(() => (visible ? sheetUp(sheet.current) : undefined), [visible]);
  return () => sheetGone(sheet.current);
}

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInThisContext } from "node:vm";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { APP_VIEW_ATTRIBUTE, APP_VIEW_INIT_SCRIPT, APP_VIEW_PARAM } from "./appView";

const root = document.documentElement;
const open = (path: string) => {
  window.history.replaceState(null, "", path);
  // The page's own inline script, run as the browser runs it.
  runInThisContext(APP_VIEW_INIT_SCRIPT);
};

describe("pages opened from the phone app", () => {
  afterEach(() => {
    root.removeAttribute(APP_VIEW_ATTRIBUTE);
    window.history.replaceState(null, "", "/");
  });

  it("marks <html> only when the app's own mark is in the address", () => {
    for (const path of ["/terms", "/terms?app=0", "/terms?app=", "/terms?from=app"]) {
      open(path);
      expect([path, root.hasAttribute(APP_VIEW_ATTRIBUTE)]).toEqual([path, false]);
    }
    open("/cookies?app=1#counting-visits");
    expect(root.hasAttribute(APP_VIEW_ATTRIBUTE)).toBe(true);
  });

  it("reads the mark the phone sends", () => {
    const phone = readFileSync(
      resolve(import.meta.dirname, "../../../mobile/src/navigation/sitePage.ts"),
      "utf8",
    );
    expect(phone).toContain(`APP_VIEW_QUERY = "${APP_VIEW_PARAM}=1"`);
  });
});

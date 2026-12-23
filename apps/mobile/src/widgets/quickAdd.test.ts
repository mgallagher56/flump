import { QUICK_ACTION_KEYS } from "@flump/api-contract";
import { APP_NAME } from "@flump/copy/brand";
import { dark, light } from "@flump/tokens/native";
import type { AppStateStatus } from "react-native";
import { QUICK_ADD_WIDGET_COPY } from "../copy/homeWidgets";
import { createHomeWidgets, createTextScaling, redrawAroundUse } from "./homeWidgets";
import { quickAddProps } from "./quickAddContent";
import { QUICK_ADD_RESTING } from "./quickAddResting";

describe("what the Quick add widget is handed (F4)", () => {
  it("the typed-out name is the brand's, and each theme has its own colours", () => {
    expect(QUICK_ADD_WIDGET_COPY.open).toBe(`Open ${APP_NAME}`);
    expect(QUICK_ADD_RESTING.light.card).toBe(light.colors["surface.card"]);
    expect(QUICK_ADD_RESTING.dark.card).toBe(dark.colors["surface.card"]);
  });

  it("one button per action, in the person's order, each with its own link", () => {
    const { actions } = quickAddProps(["logWork", "addExpense"]);
    expect(actions.map(({ label, url }) => [label, url])).toEqual([
      ["Log work", "flump://quick/logWork"],
      ["Add expense", "flump://quick/addExpense"],
    ]);
  });

  it("holds no figures: the phone keeps what a widget shows unsealed", () => {
    const {
      light: _light,
      dark: _dark,
      textScale: _scale,
      labelSize: _size,
      ...words
    } = quickAddProps(QUICK_ACTION_KEYS);
    expect(JSON.stringify(words)).not.toMatch(/[£$€\d]/);
  });
});

describe("the app's side of the widgets", () => {
  it("writes only when the list changes, and always on a wipe", async () => {
    const updateSnapshot = jest.fn();
    const widgets = createHomeWidgets({ updateSnapshot });
    widgets.showQuickActions(["logWork"]);
    widgets.showQuickActions(["logWork"]);
    expect(updateSnapshot).toHaveBeenCalledTimes(1);
    await widgets.clear();
    expect(updateSnapshot).toHaveBeenLastCalledWith(QUICK_ADD_RESTING);
    await widgets.clear();
    expect(updateSnapshot).toHaveBeenCalledTimes(3);
    widgets.showQuickActions(["logWork"]);
    expect(updateSnapshot).toHaveBeenLastCalledWith(quickAddProps(["logWork"]));
  });

  it("a wipe the phone refuses does not stop the rest of a sign-out", async () => {
    const updateSnapshot = jest.fn(() => {
      throw new Error("refused");
    });
    await expect(createHomeWidgets({ updateSnapshot }).clear()).resolves.toBeUndefined();
  });

  it("Android's are drawn again at the start, on coming back and on leaving, for light and dark", () => {
    const listeners: Array<(state: AppStateStatus) => void> = [];
    const appState = {
      addEventListener: (_type: "change", listener: (state: AppStateStatus) => void) => {
        listeners.push(listener);
        return { remove: jest.fn() };
      },
    };
    const redraw = jest.fn(() => {
      throw new Error("refused");
    });
    redrawAroundUse(redraw, appState);
    expect(redraw).toHaveBeenCalledTimes(1);
    for (const state of ["inactive", "background", "active"] as const) {
      listeners[0]?.(state);
    }
    expect(redraw).toHaveBeenCalledTimes(3);
  });

  it("Android's are told the phone's text size, and again when it has changed", () => {
    let size = 1;
    const updateSnapshot = jest.fn();
    const { scaled, redraw } = createTextScaling(() => size);
    const widget = scaled({ updateSnapshot });
    redraw();
    expect(updateSnapshot).not.toHaveBeenCalled();
    widget.updateSnapshot({ textScale: 1, words: "Off" });
    redraw();
    expect(updateSnapshot).toHaveBeenCalledTimes(1);
    size = 2;
    redraw();
    redraw();
    expect(updateSnapshot.mock.calls).toEqual([
      [{ textScale: 1, words: "Off" }],
      [{ textScale: 2, words: "Off" }],
    ]);
  });
});

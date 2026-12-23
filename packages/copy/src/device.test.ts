import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  APP_LOCK,
  EXPORT,
  LOCKED,
  reauthConfirmed,
  typePhraseLabel,
  WEB_RESET,
} from "./accountData.js";
import { setDeviceNoun } from "./device.js";
import type { DeviceNoun } from "./device.js";
import * as settings from "./settings.js";

afterEach(() => setDeviceNoun("phone"));

/** Every word in a set, with the ones worked out when they are read. */
const said = (words: object): string =>
  Object.values(words)
    .filter((word) => typeof word === "string")
    .join(" ");

describe("words that name the device in the person's hand", () => {
  it.each<DeviceNoun>(["iPad", "device"])("say %s and never phone", (noun) => {
    setDeviceNoun(noun);
    expect(EXPORT.shared).toBe(`Flump has removed its copy of the file from this ${noun}.`);
    expect(APP_LOCK.noScreenLock).toBe(`Set a screen lock on this ${noun} to use app lock.`);
    expect(LOCKED.noScreenLock).toContain(`This ${noun} no longer has a screen lock`);
    for (const words of [
      settings.PHONE,
      settings.HIDE_AMOUNTS,
      settings.CHECK_IN_REMINDER,
      settings.VISIT_COUNT,
    ]) {
      expect(said(words)).toContain(noun);
      expect(said(words)).not.toMatch(/\b(this|your) phone\b/i);
    }
  });
});

describe("deleting your data", () => {
  it("names UK tax only for someone under UK rules", () => {
    expect(WEB_RESET.description(true)).toContain("budget entries and tax records");
    expect(WEB_RESET.description(false)).toContain("budget entries and other records");
    expect(WEB_RESET.list(true)).toContain("All income and cost records by tax year");
    expect(WEB_RESET.list(false).join(" ")).not.toContain("tax");
  });

  it("names the words to type and the button to press", () => {
    expect(typePhraseLabel("DELETE")).toBe("Type DELETE to confirm");
    expect(reauthConfirmed("Delete account")).toBe(
      'You signed in again. Select "Delete account" to finish.',
    );
  });
});

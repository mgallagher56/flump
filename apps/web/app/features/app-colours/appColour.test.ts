// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { appColoursOpen, shownAppColour } from "./appColour";
import { appColoursHref } from "./appColours.server";

describe("app colours", () => {
  it("are open only with both areas known to be open", () => {
    expect(appColoursOpen(["appColours", "plus"])).toBe(true);
    for (const features of [["appColours"], ["plus"], [], null, undefined] as const) {
      expect(appColoursOpen(features)).toBe(false);
    }
  });

  it("show the saved colour only while the person has Plus", () => {
    expect(shownAppColour({ appColour: "sky", plusLook: true })).toBe("sky");
    expect(shownAppColour({ appColour: "sky", plusLook: false })).toBeNull();
    expect(shownAppColour({ appColour: "sky" })).toBeNull();
    expect(shownAppColour(null)).toBeNull();
  });

  it("read mint, and a colour this app does not know, as mint", () => {
    expect(shownAppColour({ appColour: null, plusLook: true })).toBeNull();
    expect(shownAppColour({ appColour: "teal", plusLook: true })).toBeNull();
    expect(shownAppColour({ appColour: "#D5A0D8", plusLook: true })).toBeNull();
  });

  it("show a colour of the person's own", () => {
    expect(shownAppColour({ appColour: "#d5a0d8", plusLook: true })).toBe("#d5a0d8");
    expect(shownAppColour({ appColour: "#d5a0d8", plusLook: false })).toBeNull();
  });

  it("name their stylesheet only to somebody they are open to", () => {
    expect(appColoursHref(["appColours", "plus"])).toBeTypeOf("string");
    expect(appColoursHref(["plus"])).toBeNull();
    expect(appColoursHref(null)).toBeNull();
  });
});

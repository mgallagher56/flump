import { Platform } from "react-native";
import { numberPadDone } from "./numberPadDone";

describe("numberPadDone", () => {
  it.each([
    ["ios", "number-pad", { inputAccessoryViewButtonLabel: "Done" }],
    ["ios", "decimal-pad", { inputAccessoryViewButtonLabel: "Done" }],
    ["ios", "numeric", { inputAccessoryViewButtonLabel: "Done" }],
    ["ios", "numbers-and-punctuation", {}],
    ["ios", "email-address", {}],
    ["ios", undefined, {}],
    ["android", "number-pad", {}],
    ["android", "decimal-pad", {}],
  ] as const)("%s, %s keyboard: %j", (os, keyboardType, expected) => {
    const platformOs = jest.replaceProperty(Platform, "OS", os);
    try {
      expect(numberPadDone(keyboardType)).toEqual(expected);
    } finally {
      platformOs.restore();
    }
  });
});

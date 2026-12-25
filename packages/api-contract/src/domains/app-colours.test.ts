import { describe, expect, it } from "vite-plus/test";
import { APP_COLOUR_KEYS, isOwnColour, resolveAppColour } from "./app-colours.js";
import { UpdateProfileRequest } from "./update-profile.js";

const refused = ["#D5A0D8", "#d5a0d", "#d5a0d8f", "d5a0d8", "#d5a0d8\n", '#d5a0d8"]{}', "teal", ""];

describe("the app's colour", () => {
  it.each([...APP_COLOUR_KEYS, "#d5a0d8"])("reads and saves %s", (colour) => {
    expect(resolveAppColour(colour)).toBe(colour);
    expect(UpdateProfileRequest.parse({ appColour: colour }).appColour).toBe(colour);
  });

  it.each(refused)("reads %j as mint, and never saves it", (colour) => {
    expect(isOwnColour(colour)).toBe(false);
    expect(resolveAppColour(colour)).toBeNull();
    expect(UpdateProfileRequest.safeParse({ appColour: colour }).success).toBe(false);
  });
});

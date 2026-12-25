import type { ColorKey } from "@flump/tokens/native";

export type WashTint = Extract<ColorKey, "surface.tint.teal" | "surface.tint.sky">;

export const WASH_HEIGHT = "50%";

export const WASH_STOPS = [
  { at: "0", opacity: 0.6 },
  { at: "0.5", opacity: 0.5 },
  { at: "1", opacity: 0 },
] as const;

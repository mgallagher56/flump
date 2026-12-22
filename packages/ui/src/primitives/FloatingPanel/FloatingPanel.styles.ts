import { cva } from "../../../styled-system/css";
import { floatingMenuMotion } from "./floatingMotion";

export const floatingPanelRecipe = cva({
  base: { _motionSafe: floatingMenuMotion },
  variants: {
    origin: {
      topLeft: { transformOrigin: "top left" },
      topRight: { transformOrigin: "top right" },
    },
  },
});

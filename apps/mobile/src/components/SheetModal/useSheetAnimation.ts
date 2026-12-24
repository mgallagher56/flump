import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";

/** How a sheet arrives: it slides, or appears at once when less motion is asked for. */
export function useSheetAnimation(): "slide" | "none" {
  const { system, chosen } = useMotionPreference();
  return system || chosen ? "none" : "slide";
}

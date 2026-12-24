import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";

export function useSheetAnimation(): "slide" | "none" {
  const { system, chosen } = useMotionPreference();
  return system || chosen ? "none" : "slide";
}

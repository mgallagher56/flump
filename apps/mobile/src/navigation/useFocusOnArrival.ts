import { useEffect } from "react";
import type { HostInstance } from "react-native";
import { readNewScreen } from "../device/focusScreenReader";
import { useFocusAfterDraw } from "./useFocusAfterDraw";

export function useFocusOnArrival<T extends HostInstance>() {
  const { target, focusTarget } = useFocusAfterDraw<T>({ alreadyShown: true, move: readNewScreen });
  useEffect(focusTarget, [focusTarget]);
  return target;
}

import { NavigationContext } from "expo-router/react-navigation";
import { useContext, useEffect } from "react";

/**
 * Keeps iOS's swipe back to the page's left edge while the component calling it is shown, for
 * controls that are dragged sideways. From iOS 26 that swipe starts anywhere on a page and takes the
 * finger from them. It is set ahead of a touch, because iOS picks who may follow a finger as it lands.
 */
export function useBackSwipeFromEdgeOnly() {
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    navigation?.setOptions({ fullScreenGestureEnabled: false });
    return () => navigation?.setOptions({ fullScreenGestureEnabled: undefined });
  }, [navigation]);
}

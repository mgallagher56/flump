import { renderHook } from "@testing-library/react-native";
import { NavigationContext } from "expo-router/react-navigation";
import type { ReactElement } from "react";
import { useBackSwipeFromEdgeOnly } from "./useBackSwipeFromEdgeOnly";

it("keeps the swipe back to the edge while shown, and gives it back after", async () => {
  const setOptions = jest.fn();
  const navigation = Object.assign(Object.create(null), { setOptions });
  const { unmount } = await renderHook(() => useBackSwipeFromEdgeOnly(), {
    wrapper: ({ children }: { children: ReactElement }) => (
      <NavigationContext.Provider value={navigation}>{children}</NavigationContext.Provider>
    ),
  });
  expect(setOptions.mock.calls).toEqual([[{ fullScreenGestureEnabled: false }]]);
  await unmount();
  expect(setOptions).toHaveBeenLastCalledWith({ fullScreenGestureEnabled: undefined });
});

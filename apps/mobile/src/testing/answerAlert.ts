import { act } from "@testing-library/react-native";
import type { Alert } from "react-native";

export async function answerAlert(
  alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
  button: string,
): Promise<void> {
  const buttons = alert.mock.lastCall?.[2] ?? [];
  await act(async () => {
    buttons.find(({ text }) => text === button)?.onPress?.();
  });
}

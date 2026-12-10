/**
 * Tests only: runs `run` with React Native's `Platform.OS` set to `os`, and puts it back afterwards,
 * even when `run` fails, so the next test sees Jest's own platform.
 */
import { Platform } from "react-native";

export async function onPlatform<T>(os: typeof Platform.OS, run: () => T | Promise<T>): Promise<T> {
  const platformOs = jest.replaceProperty(Platform, "OS", os);
  try {
    return await run();
  } finally {
    platformOs.restore();
  }
}

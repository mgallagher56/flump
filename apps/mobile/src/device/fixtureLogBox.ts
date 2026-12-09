import { LogBox } from "react-native";

export interface FixtureLogBoxSource {
  readonly EXPO_PUBLIC_WORKOS_API_URL?: string;
}

type LogBoxControl = Pick<typeof LogBox, "ignoreAllLogs">;

/**
 * Hides React Native's LogBox toasts ("Open debugger to view warnings") in an e2e or device-check
 * build, whose toast caught Maestro's taps on a sheet's Save button (S18 follow-up). Such a build
 * is the one pointed at the fixture server: `EXPO_PUBLIC_WORKOS_API_URL` is set by the `e2e` EAS
 * profile, `e2e/run-local.sh` and the by-hand steps in `e2e/README.md`, and is refused in a
 * release build (`readAuthConfig`). A development build on the real settings keeps LogBox.
 */
export function hideLogBoxInFixtureBuild(
  source: FixtureLogBoxSource,
  options: { devBuild: boolean },
  logBox: LogBoxControl = LogBox,
): boolean {
  if (!options.devBuild || !source.EXPO_PUBLIC_WORKOS_API_URL?.trim()) {
    return false;
  }
  logBox.ignoreAllLogs(true);
  return true;
}

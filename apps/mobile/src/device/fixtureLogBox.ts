import { LogBox } from "react-native";

export interface FixtureLogBoxSource {
  readonly EXPO_PUBLIC_WORKOS_API_URL?: string;
}

type LogBoxControl = Pick<typeof LogBox, "ignoreAllLogs">;

/**
 * Whether this is an e2e or device-check build: a development build pointed at the fixture server.
 * `EXPO_PUBLIC_WORKOS_API_URL` is set by the `e2e` EAS profile, `e2e/run-local.sh`,
 * `e2e/run-local-ios.sh` and the by-hand steps in `e2e/README.md`, and is refused in a release
 * build (`readAuthConfig`). A development build on the real settings is not one.
 */
export function isFixtureBuild(
  source: FixtureLogBoxSource,
  options: { devBuild: boolean },
): boolean {
  return options.devBuild && Boolean(source.EXPO_PUBLIC_WORKOS_API_URL?.trim());
}

/**
 * Hides React Native's LogBox toasts ("Open debugger to view warnings") in a fixture build
 * (`isFixtureBuild`), whose toast caught Maestro's taps on a sheet's Save button (S18 follow-up).
 * A development build on the real settings keeps LogBox.
 */
export function hideLogBoxInFixtureBuild(
  source: FixtureLogBoxSource,
  options: { devBuild: boolean },
  logBox: LogBoxControl = LogBox,
): boolean {
  if (!isFixtureBuild(source, options)) {
    return false;
  }
  logBox.ignoreAllLogs(true);
  return true;
}

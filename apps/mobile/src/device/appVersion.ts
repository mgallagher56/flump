import Constants from "expo-constants";

/**
 * This build's version, from the app config: the one value the version gate sends
 * (`createAppSession`), the feedback email names and More shows. "0.0.0" when the config cannot
 * be read.
 */
export function appVersion(): string {
  return Constants.expoConfig?.version ?? "0.0.0";
}

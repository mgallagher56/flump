const PREFIX = "{colors.";

/**
 * The path inside a colour token reference such as `{colors.mint.950}` (`mint.950`), or
 * undefined for anything else. Plain prefix and suffix checks, no regex (Semgrep regex DoS).
 */
export const colourReference = (value: string): string | undefined => {
  if (!value.startsWith(PREFIX) || !value.endsWith("}")) {
    return undefined;
  }
  const path = value.slice(PREFIX.length, -1);
  return path === "" ? undefined : path;
};

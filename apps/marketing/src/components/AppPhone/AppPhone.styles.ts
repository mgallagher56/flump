import { css } from "@repo/ui/styled-system/css";

/** The phone with its caption under it, centred in whatever column holds it. */
export const figure = css({
  margin: 0,
  display: "grid",
  justifyItems: "center",
  gap: "4",
  width: "full",
});

/**
 * Each theme shows its own capture; the other is display none, so it is not read out. Dark
 * comes from the theme script, or from the system setting with JavaScript off (D30).
 */
export const shotLight = css({ display: { base: "block", _dark: "none", _systemDark: "none" } });

export const shotDark = css({ display: { base: "none", _dark: "block", _systemDark: "block" } });

export const caption = css({ textStyle: "body.sm", color: "text.secondary", textAlign: "center" });

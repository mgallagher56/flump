import { css } from "@repo/ui/styled-system/css";

export const ways = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "3",
  mb: "6",
  _empty: { display: "none" },
});

export const stepList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "6",
});

export const stepItem = css({
  display: "grid",
  gridTemplateColumns: "32px minmax(0, 1fr)",
  columnGap: "3",
  alignItems: "start",
});

export const stepBody = css({ display: "grid", gap: "3", minWidth: 0, pt: "1" });

export const stepText = css({ margin: 0, color: "text.primary" });

export const picture = css({
  display: "block",
  overflow: "hidden",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  borderRadius: "xl",
});

export const webPicture = css({ "@media (max-width: 47.99rem)": { ms: "-44px" } });

export const phonePicture = css({ width: "full", maxWidth: "sm" });

const shot = { width: "full", height: "auto" } as const;

export const pictureLight = css({
  ...shot,
  display: { base: "block", _dark: "none", _systemDark: "none" },
});

export const pictureDark = css({
  ...shot,
  display: { base: "none", _dark: "block", _systemDark: "block" },
});

export const pictureNote = css({
  margin: 0,
  mt: "4",
  textStyle: "body.sm",
  color: "text.secondary",
});

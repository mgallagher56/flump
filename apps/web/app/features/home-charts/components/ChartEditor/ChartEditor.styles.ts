import { cva } from "@repo/ui/styled-system/css";

export const editorStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "5" },
});

export const editorPreview = cva({ base: { position: "relative", minWidth: 0 } });

export const previewStamp = cva({
  base: { position: "absolute", insetInlineStart: "4", top: "4" },
});

export const partsGroup = cva({
  base: { borderWidth: "0", margin: 0, minWidth: 0, padding: 0 },
});

export const partsLegend = cva({
  base: { padding: 0, mb: "1", textStyle: "label.md", color: "text.primary" },
});

export const partsList = cva({
  base: { listStyle: "none", margin: 0, padding: 0 },
  variants: { nested: { true: { paddingInlineStart: "7" }, false: {} } },
});

/** A part's colour and name, with what it stands at now at the end of the row. */
export const partRow = cva({
  base: { display: "flex", alignItems: "center", gap: "3", minWidth: 0 },
});

export const partCheck = cva({ base: { flex: "1 1 auto", minWidth: 0 } });

export const partName = cva({
  base: { display: "inline-flex", alignItems: "center", gap: "2" },
});

export const partAmount = cva({
  base: {
    flexShrink: 0,
    textStyle: "body.sm",
    fontWeight: "semibold",
    fontVariantNumeric: "tabular-nums",
  },
});

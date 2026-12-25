import { cva } from "@repo/ui/styled-system/css";

/** A round sample of a colour. Its fill comes with the colours' own stylesheet. */
export const swatch = cva({
  base: { display: "block", width: "32px", height: "32px", borderRadius: "full" },
});

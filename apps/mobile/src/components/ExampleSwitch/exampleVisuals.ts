import type { ExampleId } from "@flump/copy/example";
import type { IconName } from "../../navigation/navItems";
import type { IconTileTone } from "../IconTile/IconTile.styles";

/** Each example's stamp, on its card, the switch and the details. */
export const EXAMPLE_VISUAL: Readonly<Record<ExampleId, { icon: IconName; tone: IconTileTone }>> = {
  renting: { icon: "key-round", tone: "sky" },
  mortgage: { icon: "house", tone: "teal" },
};

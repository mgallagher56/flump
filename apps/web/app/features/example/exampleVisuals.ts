import type { ExampleId } from "@flump/copy/example";
import { House, KeyRound } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { IconTileTone } from "@repo/ui";

/** Each example's stamp, on its card, the switch and the details. */
export const EXAMPLE_VISUAL: Readonly<
  Record<ExampleId, { icon: IconComponent; tone: IconTileTone }>
> = {
  renting: { icon: KeyRound, tone: "sky" },
  mortgage: { icon: House, tone: "teal" },
};

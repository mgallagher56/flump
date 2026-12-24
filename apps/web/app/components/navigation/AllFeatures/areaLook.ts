import { ICON_TILE_DOMAIN_TONE } from "@repo/ui";
import type { IconTileDomain, IconTileTone } from "@repo/ui";
import { areaFor } from "~/utils/areaFor";
import type { NavRouteItem } from "../navConfig";

const isDomain = (key: string): key is IconTileDomain => key in ICON_TILE_DOMAIN_TONE;

/** The ink of a page's tile: its area's colour, as on Home's cards; teal for a page outside them. */
export function tileTone({ key, route = "/" }: NavRouteItem): IconTileTone {
  const area = areaFor(route);
  const domain = isDomain(key) ? key : area;
  return isDomain(domain) ? ICON_TILE_DOMAIN_TONE[domain] : "teal";
}

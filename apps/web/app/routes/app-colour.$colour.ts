import { isOwnColour } from "@flump/api-contract";
import { ownColourSheet } from "@flump/tokens/colour-sheet";
import { COLOUR_SHEET_VERSION } from "@flump/tokens/colour-sheet-version";
import type { LoaderFunctionArgs } from "react-router";

/**
 * Resource route: the stylesheet of one colour a person picked for themselves, from the six digits
 * in its address. It reads nothing about anybody. A browser keeps the answer to this release's
 * version, and no other. Only "#rrggbb" gets a sheet, because the digits are written into it.
 */
export function loader({ params, url }: LoaderFunctionArgs) {
  const colour = `#${params.colour}`;
  if (!isOwnColour(colour)) {
    return new Response("Not found", { status: 404 });
  }
  const current = url.searchParams.get("v") === COLOUR_SHEET_VERSION;
  return new Response(ownColourSheet(colour), {
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": current ? "private, max-age=31536000, immutable" : "no-store",
    },
  });
}

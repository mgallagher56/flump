import { isOwnColour } from "@flump/api-contract";
import { ownColourSheet } from "@flump/tokens/colour-sheet";
import type { LoaderFunctionArgs } from "react-router";

/**
 * Resource route: the stylesheet of one colour a person picked for themselves, from the six digits
 * in its address. It reads nothing about anybody, and one address never changes its answer. Only
 * "#rrggbb" gets one, because the digits are written into the stylesheet.
 */
export function loader({ params }: LoaderFunctionArgs) {
  const colour = `#${params.colour}`;
  if (!isOwnColour(colour)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(ownColourSheet(colour), {
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}

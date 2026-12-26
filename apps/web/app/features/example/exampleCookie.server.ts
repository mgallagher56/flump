import { EXAMPLE_IDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { COOKIES } from "@flump/product";

/**
 * Which example somebody with no account is looking around with. It ends with the browser session,
 * and holds the example's name and nothing about the person.
 */
const COOKIE_NAME = COOKIES.example;

function cookie(request: Request, value: string, attributes = ""): string {
  const behindHttpsProxy =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";
  const secure = new URL(request.url).protocol === "https:" || behindHttpsProxy ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax${attributes}${secure}`;
}

export const exampleCookie = (request: Request, id: ExampleId): string => cookie(request, id);

export const clearExampleCookie = (request: Request): string => cookie(request, "", "; Max-Age=0");

/** The example chosen, or null when there is none or it is not one of ours. */
export function readExampleCookie(request: Request): ExampleId | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE_NAME) {
      return EXAMPLE_IDS.find((id) => id === value) ?? null;
    }
  }
  return null;
}

/** A link's token, an hour at most: long enough to sign in or make an account. */
const MAX_AGE_SECONDS = 60 * 60;

function secureFlag(request: Request): string {
  const url = new URL(request.url);
  const behindHttpsProxy =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";
  return url.protocol === "https:" || behindHttpsProxy ? "; Secure" : "";
}

export interface LinkTokenCookie {
  /** The Set-Cookie value that keeps `token`. */
  set: (token: string, request: Request) => string;
  /** The Set-Cookie value that removes it. */
  clear: (request: Request) => string;
  /** The token from the request, or null when absent or not shaped like one. */
  read: (request: Request) => string | null;
}

/**
 * The cookie that holds a private link's token between opening the link and accepting it, so the
 * token leaves the address bar at once. HttpOnly (no script sees it), sent only under `path`, and
 * cleared by the page once the link is accepted or found unusable.
 */
export function linkTokenCookie(options: {
  name: string;
  path: string;
  /** The token's shape, from the contract. */
  token: { safeParse: (value: unknown) => { success: boolean } };
}): LinkTokenCookie {
  const { name, path, token: shape } = options;
  const cookie = (value: string, maxAge: number, request: Request) =>
    `${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag(request)}`;
  return {
    set: (token, request) => cookie(token, MAX_AGE_SECONDS, request),
    clear: (request) => cookie("", 0, request),
    read: (request) => {
      const header = request.headers.get("Cookie") ?? "";
      for (const part of header.split(";")) {
        const [key, ...rest] = part.trim().split("=");
        if (key === name) {
          const value = rest.join("=");
          return shape.safeParse(value).success ? value : null;
        }
      }
      return null;
    },
  };
}

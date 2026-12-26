import type { NextFunction, Request, Response } from "express";
import {
  NON_DOCUMENT_CSP,
  SECURITY_HEADERS,
  wantsNonDocumentCsp,
} from "../app/security/headers.server";

const CSP = "content-security-policy";
const DEFAULT_CSP = SECURITY_HEADERS["Content-Security-Policy"];

type WriteHeadArgs = Parameters<Response["writeHead"]>;

function headerFromObject(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
    return undefined;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) {
      return Array.isArray(value) ? value.join(", ") : String(value);
    }
  }
  return undefined;
}

/**
 * First middleware (E20 D4 reopened, see docs/audit/plans/DECISIONS.md). React Router builds some
 * responses outside any supported hook (the document CSRF 400, document-level catch 500s,
 * `/__manifest`) and `express.static` serves files without touching the app, so none of them carry
 * the security headers. This stamps the full set from `SECURITY_HEADERS` (the single source) on
 * every response before anything else runs.
 *
 * Set-if-absent semantics for the app: `@react-router/express` copies the app's headers onto the
 * response with `res.append`, which would duplicate our defaults. The first `append` of a default
 * header therefore replaces the default instead, so a header the app sets itself (for example the
 * nonce CSP of E20-N11) always wins and is never doubled.
 *
 * Non-document responses (see `wantsNonDocumentCsp`) the app did not give a CSP are upgraded, at
 * header-flush time when the Content-Type is known, from the `frame-ancestors`-only default to
 * `NON_DOCUMENT_CSP`. A CSP the app set (appended, `setHeader`ed or passed to `writeHead`) is never
 * touched, so documents keep exactly the app's enforced `frame-ancestors 'none'` header.
 */
export function securityHeaders() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const pending = new Set<string>();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(name, value);
      pending.add(name.toLowerCase());
    }
    const append = res.append.bind(res);
    res.append = ((field: string, value?: string | Array<string>) => {
      const key = field.toLowerCase();
      if (pending.delete(key)) {
        res.removeHeader(key);
      }
      return append(field, value);
    }) as Response["append"];

    const writeHead = res.writeHead.bind(res) as (...args: WriteHeadArgs) => Response;
    res.writeHead = ((...args: WriteHeadArgs) => {
      // Never throw into the request path: if the decision logic fails for any reason the
      // response simply keeps the default header (the original writeHead still runs below).
      try {
        const headersArg = args.find((arg) => typeof arg === "object" && arg !== null);
        // A raw header array cannot be inspected cheaply; never touch the default in that case.
        const appSetCsp =
          headerFromObject(headersArg, CSP) !== undefined || Array.isArray(headersArg);
        if (
          !res.headersSent &&
          !appSetCsp &&
          pending.has(CSP) &&
          res.getHeader(CSP) === DEFAULT_CSP &&
          wantsNonDocumentCsp(
            headerFromObject(headersArg, "content-type") ??
              String(res.getHeader("content-type") ?? ""),
            typeof args[0] === "number" ? args[0] : res.statusCode,
          )
        ) {
          res.setHeader(CSP, NON_DOCUMENT_CSP);
        }
      } catch {
        // keep the default CSP
      }
      return writeHead(...args);
    }) as Response["writeHead"];
    next();
  };
}

import type { BaseRoute } from "@flump/api-contract";
import { Inject, Injectable } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import { API_VERSION_PREFIX, setDeprecationHeaders } from "../config/v1-alias.middleware";
import { API_ROUTES, matchedRoute } from "./route-table";
import type { RouteTable } from "./route-table";

interface RequestLike {
  method?: string;
  route?: { path?: unknown };
  params?: Record<string, string>;
}

/** The /v1 URL of `route` with the request's path params filled in (encoded). */
export function successorPath(route: BaseRoute, params: Record<string, string> = {}): string {
  const path = route.path.replaceAll(/:([A-Za-z0-9_]+)/g, (_, name: string) =>
    encodeURIComponent(String(params[name] ?? `:${name}`)),
  );
  return `${API_VERSION_PREFIX}/${path}`;
}

/**
 * Deprecated route aliases (`aliasOf` in the manifest, docs/api/versioning.md) answer with
 * `Deprecation: true` and a `Link` to the route that replaces them, on /v1 and unversioned paths
 * alike. Runs whatever the contract mode, and never fails a request.
 */
@Injectable()
export class DeprecationInterceptor implements NestInterceptor {
  constructor(@Inject(API_ROUTES) private readonly routes: RouteTable) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }
    try {
      const http = context.switchToHttp();
      const req = http.getRequest<RequestLike>();
      const route = matchedRoute(this.routes, req);
      const successor = route?.aliasOf
        ? this.routes.all.find((r) => r.id === route.aliasOf)
        : undefined;
      if (successor) {
        setDeprecationHeaders(http.getResponse(), successorPath(successor, req.params));
      }
    } catch {
      // Headers are advisory: a failure here must never affect the request.
    }
    return next.handle();
  }
}

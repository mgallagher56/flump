import type { BaseRoute } from "@flump/api-contract";
import { Global, Module } from "@nestjs/common";
import type { DynamicModule } from "@nestjs/common";

/** The routes a product serves, for the checks that run on every request. */
export interface RouteTable {
  all: ReadonlyArray<BaseRoute>;
  /** Every group a route can be in. */
  groups: ReadonlyArray<string>;
  /** The route for an HTTP method and a Nest path template (no leading slash). */
  find: (method: string, path: string) => BaseRoute | undefined;
  /** Whether a route takes the `Idempotency-Key` header. */
  isIdempotent: (route: BaseRoute) => boolean;
}

/** The DI token of the product's routes. */
export const API_ROUTES = "API_ROUTES";

/** Provides the product's routes to every module. */
@Global()
@Module({})
export class ApiRoutesModule {
  static forRoot(routes: RouteTable): DynamicModule {
    return {
      module: ApiRoutesModule,
      providers: [{ provide: API_ROUTES, useValue: routes }],
      exports: [API_ROUTES],
    };
  }
}

/** The product's route a request matched, or undefined for one its list does not hold. */
export const matchedRoute = (
  routes: Pick<RouteTable, "find">,
  req: { method?: string; route?: { path?: unknown } },
): BaseRoute | undefined =>
  typeof req.route?.path === "string" && req.method
    ? routes.find(req.method.toUpperCase(), req.route.path.replace(/^\//, ""))
    : undefined;

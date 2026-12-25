import { allRoutes, CONTRACT_GROUPS, findRoute, isIdempotentRoute } from "@flump/api-contract";
import type { RouteTable } from "../contract/route-table";

/** Flump's API, for the shared request checks (ApiRoutesModule.forRoot). */
export const FLUMP_ROUTES: RouteTable = {
  all: allRoutes,
  groups: CONTRACT_GROUPS,
  find: findRoute,
  isIdempotent: isIdempotentRoute,
};

import { PRODUCT } from "@flump/product";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { from, Observable, switchMap } from "rxjs";
import { API_ROUTES, matchedRoute } from "../contract/route-table";
import type { RouteTable } from "../contract/route-table";
import { FeatureStatesService } from "./feature-states.service";

/** The answer for a route whose area is switched off for the caller. */
export const featureDisabledException = () =>
  new NotFoundException({
    code: "feature_disabled",
    message: `This part of ${PRODUCT.name} is not available yet.`,
  });

/**
 * Refuses a request to a route tagged with a rollout flag (`feature` in the API contract manifest)
 * while that area is off for the caller, before the handler runs. Runs after the guards, so the
 * AuthGuard has set the user. Hiding a page in the apps is never the control; this is.
 */
@Injectable()
export class FeatureGateInterceptor implements NestInterceptor {
  constructor(
    private readonly features: FeatureStatesService,
    @Inject(API_ROUTES) private readonly routes: RouteTable,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }
    const req = context
      .switchToHttp()
      .getRequest<{ method: string; route?: { path?: unknown }; user?: { id?: unknown } }>();
    const feature = matchedRoute(this.routes, req)?.feature;
    if (feature === undefined) {
      return next.handle();
    }
    const userId = req.user?.id;
    if (typeof userId !== "string" || userId.length === 0) {
      // Every flagged route sits behind the AuthGuard; with no user, refuse rather than guess.
      throw featureDisabledException();
    }
    return from(this.features.isEnabled(feature, userId)).pipe(
      switchMap((on) => {
        if (!on) {
          throw featureDisabledException();
        }
        return next.handle();
      }),
    );
  }
}

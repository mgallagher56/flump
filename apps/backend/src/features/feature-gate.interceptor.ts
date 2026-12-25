import { findRoute } from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import { Injectable, NotFoundException } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { from, Observable, switchMap } from "rxjs";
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
  constructor(private readonly features: FeatureStatesService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }
    const req = context
      .switchToHttp()
      .getRequest<{ method: string; route?: { path?: unknown }; user?: { id?: unknown } }>();
    const path = typeof req.route?.path === "string" ? req.route.path.replace(/^\//, "") : null;
    const feature = path === null ? undefined : findRoute(req.method.toUpperCase(), path)?.feature;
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

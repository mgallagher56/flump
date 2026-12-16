import { SetMetadata } from "@nestjs/common";

export const PUBLIC_WEBHOOK = "flump:public-webhook";

/**
 * Marks a webhook route that runs outside `AuthGuard` and verifies requests by provider signature
 * instead of a user session. `test/authz/route-coverage.spec.ts` lists every allowed use so no
 * route can leave `AuthGuard` off by accident.
 */
export const PublicWebhook = (reason: string) => SetMetadata(PUBLIC_WEBHOOK, reason);

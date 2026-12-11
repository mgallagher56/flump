import { SetMetadata } from "@nestjs/common";

export const ALLOW_ERASED = "flump:allow-erased";

/**
 * Lets an erased account's token through the AuthGuard. Only for DELETE /user-profile, so a
 * deletion whose WorkOS step failed can be retried with the same (or a fresh) token.
 */
export const AllowErasedAccount = () => SetMetadata(ALLOW_ERASED, true);

import { ForbiddenException, SetMetadata } from "@nestjs/common";

export const ALLOW_WITHOUT_TERMS = "flump:allow-without-terms";

/**
 * Lets a signed-in caller who has not agreed to the terms in force through the AuthGuard. Only for
 * what a person who does not agree must still be able to do: read and record the agreement, get a
 * copy of their data, delete their account, and redeem an invite (which comes before the terms in
 * the sign-up flow). `reason` says why, and test/authz/route-coverage.spec.ts lists every use, so
 * the list cannot grow without a test changing.
 */
export const AllowWithoutTerms = (reason: string) => SetMetadata(ALLOW_WITHOUT_TERMS, reason);

/** The refusal for a caller who has not agreed. The web and mobile apps show the terms on it. */
export const termsNotAcceptedException = () =>
  new ForbiddenException({
    statusCode: 403,
    error: "terms_not_accepted",
    message: "Agree to the terms of use in Flump to carry on.",
  });

/** Settings route action intent that takes the advert's name off the account. */
export const SIGN_UP_ADVERT_INTENT = "remove-sign-up-advert" as const;

export type SignUpAdvertActionData = { intent: typeof SIGN_UP_ADVERT_INTENT; ok: boolean };

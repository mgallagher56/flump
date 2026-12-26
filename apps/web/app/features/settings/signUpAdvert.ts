export const SIGN_UP_ADVERT_INTENT = "remove-sign-up-advert" as const;

export type SignUpAdvertActionData = { intent: typeof SIGN_UP_ADVERT_INTENT; ok: boolean };

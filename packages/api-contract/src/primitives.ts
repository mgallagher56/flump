import { z } from "zod";

/** True when `v` has at most 2 decimal places. The tolerance scales with magnitude, because float error grows with it. */
export const hasAtMostTwoDecimals = (v: number): boolean => {
  const scaled = v * 100;
  return Math.abs(scaled - Math.round(scaled)) <= Math.max(1e-6, Math.abs(scaled) * 1e-12);
};

/**
 * How money travels on the wire (owner ruling D9, BE-09): a JSON number in whole units of the
 * person's one currency, never a string and never pence. Published as the description of every money field in the OpenAPI document.
 */
export const MONEY_WIRE_DESCRIPTION =
  "Money in the person's own currency (their profile's) as a JSON number (decision D9), never a string. Requests allow at most 2 decimal places.";

/** Money: a finite JSON number with at most 2 decimal places (E21 decision D3-A, D9). */
export const Money = z
  .number()
  .finite()
  .refine((v) => Math.abs(v) < 1e10, "must be below 10 billion")
  .refine(hasAtMostTwoDecimals, "at most 2 decimal places")
  .meta({ description: MONEY_WIRE_DESCRIPTION });

/**
 * Non-negative money (contributions and other amounts that are never negative). Balances are
 * signed `Money`: a liability is stored negative (BE-05 stored-balance rule).
 */
export const MoneyNonNegative = Money.refine((v) => v >= 0, "must not be negative").meta({
  description: MONEY_WIRE_DESCRIPTION,
});

/**
 * A money amount in a response (D9): a finite JSON number in pounds. Computed figures are not held
 * to the 2-decimal request rule.
 */
export const ResponseMoney = z.number().finite().meta({ description: MONEY_WIRE_DESCRIPTION });

/** A percentage where 4.5 means 4.5% (never a fraction). Columns are numeric(5,2). */
export const Percent = z
  .number()
  .finite()
  .min(0)
  .max(100)
  .refine(hasAtMostTwoDecimals, "at most 2 decimal places");

/** True when `v` has at most 4 decimal places, with the same magnitude-scaled float tolerance. */
export const hasAtMostFourDecimals = (v: number): boolean => {
  const scaled = v * 10_000;
  return Math.abs(scaled - Math.round(scaled)) <= Math.max(1e-6, Math.abs(scaled) * 1e-12);
};

/**
 * A workplace pension rate where 4.5 means 4.5%. Columns are numeric(7,4): four places, so a rate
 * worked out from pounds a month round-trips to the penny (£100 a month on £37,260 is 3.2206%).
 */
export const PensionPercent = z
  .number()
  .finite()
  .min(0)
  .max(100)
  .refine(hasAtMostFourDecimals, "at most 4 decimal places");

/**
 * Money above zero that is exactly a number of pennies: what is accepted is what is stored, with
 * nothing rounded away.
 */
export const PositiveMoney = z
  .number()
  .finite()
  .gt(0)
  .lt(1e10)
  .refine((v) => Math.round(v * 100) / 100 === v, "at most 2 decimal places")
  .meta({ description: "Money above zero, at most 2 decimal places." });

export const Uuid = z.uuid();

/** YYYY-MM-DD with a calendar check (rejects 2026-02-30). */
export const IsoDate = z.string().refine((value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}, "must be a valid YYYY-MM-DD date");

const IsoDateTimeText = z.iso.datetime({ offset: true });

/**
 * An instant as ISO text: a real calendar date, a time with seconds and a zone (`Z` or an offset such as
 * `+01:00`). `Date.parse` alone is not a check: it also reads "20 December 2026" and "1", moves
 * 30 February to 2 March, and reads a time with no zone in the server's own.
 */
export const IsoDateTime = z
  .string()
  .refine((value) => IsoDateTimeText.safeParse(value).success, "must be a valid ISO date-time");

export const Name = z.string().trim().min(1).max(120);

/**
 * The stored format of an encrypted name (E36 H4): `v<n>:<24 hex>:<32 hex>:<hex>`, lower-case hex
 * only. The backend copy is `NAME_CIPHERTEXT_PATTERN` in apps/backend/src/security/name-cipher.ts;
 * a backend test checks the two are equal.
 */
export const NAME_CIPHERTEXT_PATTERN = /^v[1-9][0-9]*:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/;

/** True when a typed value could be read back as an encrypted name. */
export function looksLikeEncryptedName(value: string): boolean {
  return NAME_CIPHERTEXT_PATTERN.test(value);
}

/** The refusal for a typed name in the encrypted format. */
export const ENCRYPTED_NAME_LOOKALIKE_MESSAGE =
  "Choose a different name. This one is in a format Flump keeps for stored data.";

/**
 * A name the backend stores encrypted (account names, goal labels, AI connection names and the words
 * typed in Split costs). Typed
 * input in the encrypted format is refused, so no stored plaintext can look like ciphertext. This
 * narrows request input only.
 */
export const EncryptedStoreName = Name.refine(
  (value) => !looksLikeEncryptedName(value),
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
);
export const Notes = z.string().max(2000);
export const Currency = z.string().regex(/^[A-Z]{3}$/, "must be a 3-letter ISO currency code");

/**
 * A to Z only. Lower-casing everything would turn some other letters into plain ones (the Kelvin sign
 * into "k"), and so one address into somebody else's.
 */
const plainLowerCase = (address: string): string =>
  address.trim().replaceAll(/[A-Z]/g, (letter) => letter.toLowerCase());

/** Whether two email addresses are the same one, whatever their capitals. */
export const sameAddress = (a: string | null, b: string | null): boolean =>
  a !== null && b !== null && plainLowerCase(a) === plainLowerCase(b);

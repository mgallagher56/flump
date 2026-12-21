const POUND_SLOTS: Readonly<Record<string, string>> = {
  "formatCurrency(0)": "£0",
  "zeroAmount()": "£0",
  "currencySymbol()": "£",
  "currencyWords()": "pounds",
};

const SLOT = String.raw`(formatCurrency\(0\)|zeroAmount\(\)|currencySymbol\(\)|currencyWords\(\))`;

const plain = (_all: string, before: string, slot: string, after: string) =>
  `"${before}${POUND_SLOTS[slot] ?? slot}${after}"`;

/**
 * Web source with its currency slots filled in for someone in pounds, for the tests that look for
 * the phone's words in web's source. A slot stands where a typed "£" or "pounds" once did, so a
 * template whose only slot is a currency one is read as the plain string it makes in pounds.
 */
export function fillCurrencySlots(source: string): string {
  const template = String.raw`\x60([^\x60$]*)\$\{${SLOT}\}([^\x60$]*)\x60`;
  return source
    .replaceAll(new RegExp(String.raw`(?<==)\{${template}\}`, "g"), plain)
    .replaceAll(new RegExp(template, "g"), plain)
    .replaceAll(
      new RegExp(String.raw`(?<!\$)\{${SLOT}\}`, "g"),
      (_all, slot: string) => POUND_SLOTS[slot] ?? slot,
    );
}

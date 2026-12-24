/** A round step (1, 2, 2.5 or 5 times a power of ten) at least `raw` wide. */
export const niceStep = (raw: number): number => {
  if (!Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
};

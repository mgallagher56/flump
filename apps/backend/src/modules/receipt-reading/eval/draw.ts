import type { Damage, TrialReceipt } from "./__fixtures__/receipts";

/**
 * A made-up receipt as an HTML page, which `apps/e2e/scripts/draw-receipts.ts` photographs in
 * Chromium at the size the apps upload (long edge 2,000 px). A page whose body is marked
 * `data-pdf` becomes a PDF.
 */

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const FONT: Record<TrialReceipt["look"], string> = {
  till: "22px/1.5 'Courier New', monospace",
  invoice: "20px/1.7 Arial, sans-serif",
  handwritten: "30px/1.6 'Bradley Hand', 'Comic Sans MS', cursive",
  email: "20px/1.7 Georgia, serif",
};
const WIDTH: Record<TrialReceipt["look"], number> = {
  till: 430,
  invoice: 640,
  handwritten: 560,
  email: 620,
};

const PAPER_DAMAGE: Record<Damage, string> = {
  faded: "color:#b9b4ad;",
  crumpled: "transform:perspective(900px) rotateX(9deg) rotateY(-8deg) skewY(2deg);",
  blurred: "filter:blur(1.6px);",
  tilted: "transform:rotate(-14deg) scale(.92);",
  dark: "",
  stained: "",
  sideways: "transform:rotate(90deg);",
  small: "zoom:.45;",
};

/** Creases, stains and shade, laid over what is printed. */
const OVER_DAMAGE: Partial<Record<Damage, string>> = {
  crumpled:
    "background:repeating-linear-gradient(63deg,#0000 0 60px,#0003 64px,#fff6 70px,#0000 84px),repeating-linear-gradient(-38deg,#0000 0 95px,#0003 99px,#fff5 106px,#0000 120px)",
  dark: "background:linear-gradient(120deg,#000b,#0007)",
  stained:
    "background:radial-gradient(circle at 60% 55%,#7a4a1a00 60px,#7a4a1a99 64px,#7a4a1a55 90px,#7a4a1a00 96px)",
};

const line = ([label, figure]: readonly [string, string]): string =>
  `<div class="line"><span>${escape(label)}</span><span>${escape(figure)}</span></div>`;

const layer = (d: Damage): string =>
  OVER_DAMAGE[d] ? `<div class="over" style="${OVER_DAMAGE[d]}"></div>` : "";

export const receiptHtml = (receipt: TrialReceipt): string => {
  const damage = receipt.damage ?? [];
  // Shade falls on the whole photo; creases and stains are on the paper alone.
  const shade = damage.filter((d) => d === "dark").map(layer);
  const marks = damage.filter((d) => d !== "dark").map(layer);
  const foot = [
    `<div class="total">${line(receipt.total)}</div>`,
    ...(receipt.after ?? []).map((text) => `<p>${escape(text)}</p>`),
  ].join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:750px;height:1000px;overflow:hidden;position:relative;display:grid;place-items:center;background:#8a7766}
body[data-pdf]{background:#fff}
.paper{position:relative;width:${WIDTH[receipt.look]}px;padding:36px 32px;background:#fdfcf8;color:#222;font:${FONT[receipt.look]};${damage.map((d) => PAPER_DAMAGE[d]).join("")}}
h1{font-size:1.4em}.line{display:flex;justify-content:space-between;gap:24px}
.items{margin:22px 0;padding:14px 0;border:solid #9998;border-width:1px 0}.total{font-weight:700;font-size:1.15em}
.over{position:absolute;inset:0}
</style><body${receipt.pdf ? " data-pdf" : ""}><div class="paper"><h1>${escape(receipt.shop)}</h1>
${receipt.under ? `<p>${escape(receipt.under)}</p>` : ""}${receipt.printedDate === null ? "" : `<p>${escape(receipt.printedDate)}</p>`}
<div class="items">${receipt.items.map(line).join("")}</div>${receipt.totalCutOff ? "" : foot}${marks.join("")}</div>
${shade.join("")}</body></html>`;
};

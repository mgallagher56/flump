/**
 * Finds what makes a page look lopsided although no box is out of place (alignment sweep, owner 25
 * Dec 2026):
 *
 * - `inset`: a button, link or list row with no edge or fill of its own that starts (or ends) where
 *   its column does, but holds its words in by its own hidden padding. The eye lines up the words,
 *   so they read as pushed in: a borderless button under a card, or rows that add their padding to
 *   the card's.
 * - `icon`: an icon beside words that is level with neither their first line nor their whole block.
 *
 * Nav, footer, charts, tables, tab rows and hidden content are left out. Runs in the browser through
 * `page.evaluate(scanAlignment)`: it must stay self contained (no imports, no outer variables).
 */
export interface Misalignment {
  rule: "inset" | "icon";
  /** How far out it is, in CSS pixels. */
  off: number;
  what: string;
}

export const scanAlignment = (): Array<Misalignment> => {
  const root = document.querySelector("main") ?? document.body;
  const SKIPPED =
    "nav, footer, table, svg svg, canvas, [role=tablist], [role=radiogroup], [role=group], [aria-hidden=true]";
  // Methods, so the function-scoping lint rule does not ask to hoist helpers that must stay inside
  // the one function sent to the browser.
  const tools = {
    shown(el: Element) {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && el.checkVisibility({ visibilityProperty: true });
    },
    px(value: string) {
      return Number.parseFloat(value) || 0;
    },
    clear(colour: string) {
      const alpha =
        /\/\s*([\d.]+)%?\s*\)$/.exec(colour)?.[1] ??
        /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(colour)?.[1];
      return colour === "transparent" || (alpha !== undefined && Number(alpha) === 0);
    },
    /** Drawn with a fill or with a line down its sides, so its own edge is what the eye lines up. */
    hasEdge(el: Element) {
      const s = getComputedStyle(el);
      return (
        !tools.clear(s.backgroundColor) ||
        s.backgroundImage !== "none" ||
        s.boxShadow !== "none" ||
        (tools.px(s.borderLeftWidth) > 0 && !tools.clear(s.borderLeftColor))
      );
    },
    /** Where an element's words and icons are, line by line. */
    lines(el: Element) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const rects: Array<DOMRect> = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent?.trim() && node.parentElement && tools.shown(node.parentElement)) {
          const range = document.createRange();
          range.selectNodeContents(node);
          rects.push(...[...range.getClientRects()].filter((r) => r.width > 1));
        }
      }
      return rects;
    },
    name(el: Element) {
      const words = (el.textContent ?? "").trim() || (el.getAttribute("aria-label") ?? "");
      return `${el.tagName.toLowerCase()} "${words.replaceAll(/\d[\d,.]*/g, "#").slice(0, 40)}"`;
    },
  };
  const found: Array<Misalignment> = [];

  for (const el of root.querySelectorAll("button, a[href], li")) {
    if (el.closest(SKIPPED) || !tools.shown(el) || tools.hasEdge(el)) {
      continue;
    }
    const style = getComputedStyle(el);
    // The nearest box that holds something else too: the column whose edge the eye compares with.
    let column = el.parentElement;
    while (
      column &&
      column !== root &&
      column.childElementCount < 2 &&
      !tools.hasEdge(column) &&
      tools.px(getComputedStyle(column).paddingLeft) === 0
    ) {
      column = column.parentElement;
    }
    if (!column) {
      continue;
    }
    const isRow = el.matches("li");
    // Rows may run to the edge of a card with no padding: their padding is then the card's own.
    let holder = isRow ? el.closest("ul, ol")?.parentElement : column;
    // Past the list's own plain wrapper, to the card or the box whose padding it sits in.
    while (
      isRow &&
      holder?.parentElement &&
      holder !== root &&
      !tools.hasEdge(holder) &&
      tools.px(getComputedStyle(holder).paddingLeft) === 0
    ) {
      holder = holder.parentElement;
    }
    if (!holder) {
      continue;
    }
    const inside = getComputedStyle(holder);
    const box = holder.getBoundingClientRect();
    const own = el.getBoundingClientRect();
    const padLeft = tools.px(inside.paddingLeft);
    const padRight = tools.px(inside.paddingRight);
    if (isRow && (padLeft < 8 || !tools.hasEdge(holder))) {
      continue;
    }
    if (!isRow && own.width > box.width - padLeft - padRight - 4) {
      continue;
    }
    // A box only as wide as its buttons has no edge to compare with.
    if (!isRow && !tools.hasEdge(holder) && holder.parentElement && holder !== root) {
      const room = getComputedStyle(holder.parentElement);
      const across =
        holder.parentElement.clientWidth - tools.px(room.paddingLeft) - tools.px(room.paddingRight);
      if (box.width < across - 2) {
        continue;
      }
    }
    const start = Math.abs(own.left - (box.left + padLeft + tools.px(inside.borderLeftWidth))) <= 1;
    const end =
      Math.abs(own.right - (box.right - padRight - tools.px(inside.borderRightWidth))) <= 1;
    const off = start ? tools.px(style.paddingLeft) : end ? tools.px(style.paddingRight) : 0;
    if (off >= 8) {
      found.push({ rule: "inset", off, what: tools.name(el) });
    }
  }

  for (const icon of root.querySelectorAll("svg")) {
    let slot: Element = icon;
    while (slot.parentElement?.childNodes.length === 1) {
      slot = slot.parentElement;
    }
    const beside = slot.nextElementSibling;
    const row = slot.parentElement;
    if (!beside || !row || icon.closest(SKIPPED.replace(", [aria-hidden=true]", ""))) {
      continue;
    }
    const lines = tools.lines(beside);
    const first = lines[0];
    if (!getComputedStyle(row).display.includes("flex") || !first || !tools.shown(icon)) {
      continue;
    }
    const mark = icon.getBoundingClientRect();
    // Beside the words, not above them, and a small one: a picture or a section's 40px icon tile is
    // placed on its own terms (SectionHeader).
    if (mark.right > first.left + 1 || slot.getBoundingClientRect().height >= 36) {
      continue;
    }
    const middle = mark.top + mark.height / 2;
    const bottom = Math.max(...lines.map((line) => line.bottom));
    const off = Math.min(
      Math.abs(middle - (first.top + first.height / 2)),
      Math.abs(middle - (first.top + bottom) / 2),
    );
    if (off > 2) {
      found.push({ rule: "icon", off: Math.round(off * 10) / 10, what: tools.name(beside) });
    }
  }
  return found;
};

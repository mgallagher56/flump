/**
 * Measures the space between boxes in the page: form fields (inputs, selects, text areas), tables,
 * and anything drawn with edges, buttons included (a border on three or more sides, or a fill that differs from what
 * is behind it). For each box it finds the nearest box below (overlapping horizontally) and to the
 * right (overlapping vertically). Two separate boxes stacked under 12px apart, or side by side
 * under 8px apart, read as cramped (spacing review, owner 10 Dec 2026): each is a finding.
 *
 * Not findings: list rows and segments of one control that touch on purpose (same size, 1.5px or
 * less apart), a slider's track under its own number box, the parts of a group (`role=group`, `radiogroup`, `tablist`), and anything inside
 * svg, canvas, inside tables, the site nav, footer or hidden content. Buttons with no border or fill
 * (ghost and link buttons) are not boxes. Boxes that overlap are not measured. Ids that carry record uuids are
 * stripped, so a finding reads the same in every run.
 *
 * Runs in the browser through `page.evaluate(scanControlGaps, rootSelector)`: it must stay self
 * contained (no imports, no outer variables).
 */
export interface ControlGap {
  axis: "below" | "right";
  gap: number;
  a: string;
  b: string;
}

export const scanControlGaps = (rootSelector: string | null): Array<ControlGap> => {
  const root: Element =
    (rootSelector && document.querySelector(rootSelector)) ||
    document.querySelector("main") ||
    document.body;
  // Methods, so the function-scoping lint rule does not ask to hoist helpers that must stay inside
  // the one function sent to the browser.
  const tools = {
    visible(el: Element) {
      const r = el.getBoundingClientRect();
      if (r.width < 16 || r.height < 16) {
        return false;
      }
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
    },
    // A colour whose alpha is zero paints nothing: rgba(r, g, b, 0) or any "... / 0)" syntax.
    // Only the alpha channel counts: rgb(255, 200, 0) is an opaque amber.
    clear(c: string) {
      const colour = c.trim();
      const alpha =
        /\/\s*([\d.]+)%?\s*\)$/.exec(colour)?.[1] ??
        /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(colour)?.[1];
      return !colour || colour === "transparent" || (alpha !== undefined && Number(alpha) === 0);
    },
    control(el: Element) {
      return el.matches(
        "input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea",
      );
    },
    /** Tag, stable id and first line of text, so a finding reads the same in every run. */
    label(el: Element) {
      const shown =
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
          ? el.value
          : el instanceof HTMLElement
            ? el.innerText
            : "";
      const text =
        (shown || el.getAttribute("aria-label") || "")
          .trim()
          .split("\n")[0]
          ?.replaceAll(/\d[\d,.]*/g, "#")
          .slice(0, 40) ?? "";
      const id = (el.getAttribute("data-testid") || el.id).replaceAll(
        /[-_]?[0-9a-f]{8}-[0-9a-f-]{27,}/gi,
        "",
      );
      // React's generated ids (_r_1_) change with render order.
      const stableId = id && !/_[rR]_/.test(id) ? `#${id}` : "";
      return `${el.tagName.toLowerCase()}${stableId} "${text}"`;
    },
  };
  const backdrop = (el: Element) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!tools.clear(s.backgroundColor) || s.backgroundImage !== "none") {
        return s.backgroundColor + s.backgroundImage;
      }
    }
    return "";
  };
  const hasEdges = (el: Element) => {
    const s = getComputedStyle(el);
    const sides = ["top", "right", "bottom", "left"].filter(
      (side) =>
        Number.parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0 &&
        s.getPropertyValue(`border-${side}-style`) !== "none" &&
        !tools.clear(s.getPropertyValue(`border-${side}-color`)),
    ).length;
    if (sides >= 3) {
      return true;
    }
    const fill =
      tools.clear(s.backgroundColor) && s.backgroundImage === "none"
        ? ""
        : s.backgroundColor + s.backgroundImage;
    return fill !== "" && fill !== backdrop(el);
  };
  const boxes = [...root.querySelectorAll("*")].filter(
    (el) =>
      !el.closest("svg, canvas, [aria-hidden=true], header[role=banner], nav, footer") &&
      !el.parentElement?.closest("table") &&
      tools.visible(el) &&
      (tools.control(el) || el.matches("table") || hasEdges(el)) &&
      !el.parentElement?.matches("[role=group], [role=radiogroup], [role=tablist]") &&
      getComputedStyle(el).position !== "fixed",
  );
  const out: Array<ControlGap> = [];
  const seen = new Set<string>();
  const rects = new Map(boxes.map((el) => [el, el.getBoundingClientRect()]));
  for (const a of boxes) {
    const ra = rects.get(a) ?? a.getBoundingClientRect();
    let below: { el: Element; gap: number } | null = null;
    let right: { el: Element; gap: number } | null = null;
    for (const b of boxes) {
      if (a === b || a.contains(b) || b.contains(a)) {
        continue;
      }
      const rb = rects.get(b) ?? b.getBoundingClientRect();
      const hOverlap = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const vOverlap = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (hOverlap > 4 && rb.top >= ra.bottom - 0.5) {
        const gap = rb.top - ra.bottom;
        if (!below || gap < below.gap) {
          below = { el: b, gap };
        }
      }
      if (vOverlap > 4 && rb.left >= ra.right - 0.5) {
        const gap = rb.left - ra.right;
        if (!right || gap < right.gap) {
          right = { el: b, gap };
        }
      }
    }
    for (const [axis, hit, limit] of [
      ["below", below, 12],
      ["right", right, 8],
    ] as const) {
      if (!hit || hit.gap >= limit) {
        continue;
      }
      const rb = rects.get(hit.el) ?? hit.el.getBoundingClientRect();
      const sameColumn = Math.abs(ra.left - rb.left) < 1 && Math.abs(ra.width - rb.width) < 1;
      const sameRow = Math.abs(ra.top - rb.top) < 1 && Math.abs(ra.height - rb.height) < 1;
      if (hit.gap <= 1.5 && (axis === "below" ? sameColumn : sameRow)) {
        continue;
      }
      // A slider's track sits under its own number box: one control (SliderField).
      if (a.matches("input[type=range]") || hit.el.matches("input[type=range]")) {
        continue;
      }
      const key = `${axis}|${tools.label(a)}|${tools.label(hit.el)}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push({
        axis,
        gap: Math.round(hit.gap * 10) / 10,
        a: tools.label(a),
        b: tools.label(hit.el),
      });
    }
  }
  return out;
};

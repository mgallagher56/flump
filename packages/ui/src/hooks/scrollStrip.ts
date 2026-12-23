/**
 * Scroll `scroller` sideways just enough to show the item `selector` finds in it. Only `scrollLeft`
 * changes, so the page never jumps vertically (unlike `scrollIntoView`).
 */
export const scrollItemIntoView = (scroller: HTMLElement | null, selector: string): void => {
  const item = scroller?.querySelector<HTMLElement>(selector);
  if (!scroller || !item) {
    return;
  }
  const box = scroller.getBoundingClientRect();
  const own = item.getBoundingClientRect();
  if (own.left < box.left) {
    scroller.scrollLeft -= box.left - own.left;
  } else if (own.right > box.right) {
    scroller.scrollLeft += own.right - box.right;
  }
};

/**
 * Marks which edges of a strip that scrolls sideways hide items (`data-overflow-start` /
 * `data-overflow-end`), so the strip can fade that edge as a cue that there is more to scroll to. A
 * strip that fits carries neither attribute and draws no fade.
 */
export const updateOverflowCue = (scroller: HTMLElement | null): void => {
  if (!scroller) {
    return;
  }
  const max = scroller.scrollWidth - scroller.clientWidth;
  scroller.toggleAttribute("data-overflow-start", max > 1 && scroller.scrollLeft > 1);
  scroller.toggleAttribute("data-overflow-end", max > 1 && scroller.scrollLeft < max - 1);
};

/**
 * Keeps the overflow cue right while the strip is scrolled or resized. Returns the clean-up. Effects
 * only run in the browser, so the server render has no cue and nothing to mismatch on hydration.
 */
export const followOverflowCue = (scroller: HTMLElement): (() => void) => {
  const update = () => updateOverflowCue(scroller);
  update();
  scroller.addEventListener("scroll", update, { passive: true });
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
  observer?.observe(scroller);
  if (scroller.firstElementChild) {
    observer?.observe(scroller.firstElementChild);
  }
  return () => {
    scroller.removeEventListener("scroll", update);
    observer?.disconnect();
  };
};

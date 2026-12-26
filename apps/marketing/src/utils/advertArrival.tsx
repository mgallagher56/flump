import { advertNamed } from "@flump/business-details/adverts";
import { ADVERT_PARAM } from "@flump/product/adverts";
import type { AdvertName } from "@flump/product/adverts";
import { VisuallyHidden } from "@repo/ui";
import { browserAsksNotToTrack } from "@repo/ui/analytics";
import { createRoot } from "react-dom/client";
import { AdvertQuestion } from "../components/AdvertQuestion/AdvertQuestion";
import { readAdvertAnswer, saveAdvertAnswer, subscribeAdvertAnswer } from "./advertChoice";
import type { AdvertAnswer } from "./advertChoice";
import { getAppUrl } from "./url";

/**
 * Somebody arrived from one of our adverts. A chunk of its own (`entry-client.tsx`), so nobody else
 * loads it.
 *
 * Until they answer, the name is only in the page's address and in the links they press, and never
 * in the browser's storage. Accepting puts it in the cookie, which the web app reads at sign-up, and
 * rejecting takes it out of the links.
 */

/**
 * Puts the name on a pressed link to this site or the web app while the question is unanswered, for
 * as long as the press takes: the page's own links stay as they were drawn.
 */
export function carryAdvert(name: AdvertName, doc: Document = document): () => void {
  const ours = new Set([window.location.origin, new URL(getAppUrl()).origin]);
  const onPress = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    const href = link?.getAttribute("href");
    if (!link || !href || href.startsWith("#") || readAdvertAnswer() !== null) {
      return;
    }
    const url = new URL(link.href);
    if (!ours.has(url.origin)) {
      return;
    }
    url.searchParams.set(ADVERT_PARAM, name);
    link.setAttribute("href", url.href);
    setTimeout(() => link.setAttribute("href", href));
  };
  doc.addEventListener("click", onPress, true);
  doc.addEventListener("auxclick", onPress, true);
  return () => {
    doc.removeEventListener("click", onPress, true);
    doc.removeEventListener("auxclick", onPress, true);
  };
}

function answer(said: AdvertAnswer): void {
  saveAdvertAnswer(said);
  // The button that had focus has gone.
  document.getElementById("main")?.focus({ preventScroll: true });
}

/**
 * Asks, unless they have answered before, the name is not ours, or the browser asks sites not to
 * track. An answer ends all of it, even in a browser that will not store the cookie. Returns the end.
 */
export function startAdvertArrival(): (() => void) | undefined {
  const name = advertNamed(new URLSearchParams(window.location.search).get(ADVERT_PARAM));
  if (name === null || browserAsksNotToTrack(navigator) || readAdvertAnswer() !== null) {
    return undefined;
  }
  const place = document.createElement("div");
  const root = createRoot(place);
  const stopCarrying = carryAdvert(name);
  const stopListening = subscribeAdvertAnswer(end);
  function end() {
    stopCarrying();
    stopListening();
    root.unmount();
    place.remove();
  }
  // Before the page, so that the keyboard and a screen reader meet the question first. A skip link
  // is still the first stop.
  document.body.prepend(place);
  root.render(
    <>
      <VisuallyHidden as="a" focusable href="#main">
        Skip to main content
      </VisuallyHidden>
      <AdvertQuestion onAccept={() => answer(name)} onReject={() => answer("no")} />
    </>,
  );
  return end;
}

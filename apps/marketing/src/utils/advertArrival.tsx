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
  document.getElementById("main")?.focus({ preventScroll: true });
}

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

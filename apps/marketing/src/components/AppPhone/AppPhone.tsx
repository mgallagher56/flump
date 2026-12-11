import type { FC } from "react";
import { PhoneFrame } from "../PhoneFrame/PhoneFrame";
import { caption, figure, shotDark, shotLight } from "./AppPhone.styles";
import homeDark from "./home-dark.webp";
import homeLight from "./home-light.webp";

/** What the capture shows, for a screen reader: the figures are an example household's. */
export const APP_PHONE_ALT =
  "The Flump app's Home screen on an Android phone, with example figures: net worth £231,400, up £2,575 since November, £135 left over each month and £9,600 owed.";

export const APP_PHONE_CAPTION = "Shown with example figures.";

/**
 * The real Flump app in a phone (owner, 11 Dec 2026: "higher fidelity for what the app really
 * looks like"): Home captured on a Pixel 8 from the app as built, light and dark, showing the
 * example home-owning household of the app's e2e fixtures (apps/e2e/support/personas.ts), with a
 * caption that says the figures are an example. The page's theme picks the capture; the other is
 * not drawn, so it is not read out. Both load at low priority rather than lazily, so the screen is
 * never blank in a capture of the page (no inline style for a background: D13, the CSP). Retake
 * both when Home's look changes.
 */
export const AppPhone: FC<{ className?: string }> = ({ className }) => (
  <figure className={className ? `${figure} ${className}` : figure} data-app-phone="">
    <PhoneFrame>
      <img
        alt={APP_PHONE_ALT}
        className={shotLight}
        decoding="async"
        height={1600}
        fetchPriority="low"
        src={homeLight}
        width={720}
      />
      <img
        alt={APP_PHONE_ALT}
        className={shotDark}
        decoding="async"
        height={1600}
        fetchPriority="low"
        src={homeDark}
        width={720}
      />
    </PhoneFrame>
    <figcaption className={caption}>{APP_PHONE_CAPTION}</figcaption>
  </figure>
);

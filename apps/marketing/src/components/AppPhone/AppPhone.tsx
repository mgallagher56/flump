import type { FC } from "react";
import { PhoneFrame } from "../PhoneFrame/PhoneFrame";
import { caption, figure, shotDark, shotLight } from "./AppPhone.styles";
import homeDark from "./home-dark.webp";
import homeLight from "./home-light.webp";

/** What the capture shows, for a screen reader: the figures are an example household's. */
export const APP_PHONE_ALT =
  "The Flump app's Home screen on an Android phone, with example figures: net worth £40,000 including the home estimate, up £811 since November, £307 left over each month and £6,000 owed.";

export const APP_PHONE_CAPTION = "Shown with example figures.";

/**
 * The real Flump app in a phone (owner, 11 Dec 2026: "higher fidelity for what the app really
 * looks like"): Home captured on a Pixel 8 from the app as built, light and dark, showing the
 * site's own sample homeowner (SAMPLE_HOUSEHOLDS.homeowner, served by the phone fixture server's
 * "sample-homeowner" scenario, so the phone shows the figures the site's samples show), with a
 * caption that says the figures are an example. The page's theme picks the capture; the other is
 * not drawn, so it is not read out. Both load at low priority rather than lazily, so the screen is
 * never blank in a capture of the page (no inline style for a background: D13, the CSP). Retake
 * both when Home's look or the sample household changes (last taken 21 Dec 2026).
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

import type { FC } from "react";
import { PhoneFrame } from "../PhoneFrame/PhoneFrame";
import { caption, figure, shotDark, shotLight } from "./AppPhone.styles";
import homeDark from "./home-dark.webp";
import homeLight from "./home-light.webp";

/** What the capture shows, for a screen reader: the figures are an example household's. */
export const APP_PHONE_ALT =
  "The Flump app's Home screen on an Android phone. It shows example figures: net worth £40,000 including the home estimate, up £811 since November, £307 left over each month and £6,000 owed.";

/** A capture of the app in each theme, and the words that stand for both. */
export interface PhoneShotProps {
  alt: string;
  light: string;
  dark: string;
  /** `lazy` for a screen the page does not open on, so only the theme shown is fetched. */
  loading?: "lazy";
}

/** One screen of the app. The page's theme picks the capture; the other is not drawn. */
export const PhoneShot: FC<PhoneShotProps> = ({ alt, light, dark, loading }) => {
  const shared = {
    decoding: "async",
    height: 1600,
    fetchPriority: "low",
    loading,
    width: 720,
  } as const;
  return (
    <>
      <img {...shared} alt={alt} className={shotLight} src={light} />
      <img {...shared} alt={alt} className={shotDark} src={dark} />
    </>
  );
};

/** The app's Home screen: what the phone shows, and where the mobile app page's tour starts. */
export const HOME_SHOT: PhoneShotProps = { alt: APP_PHONE_ALT, light: homeLight, dark: homeDark };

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
      <PhoneShot {...HOME_SHOT} />
    </PhoneFrame>
    <figcaption className={caption}>{APP_PHONE_CAPTION}</figcaption>
  </figure>
);

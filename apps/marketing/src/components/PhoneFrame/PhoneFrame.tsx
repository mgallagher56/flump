import type { FC, ReactNode } from "react";
import { body, camera, frame, keyPower, keyVolume, screen } from "./PhoneFrame.styles";

export interface PhoneFrameProps {
  /** What the screen shows: a capture of the app, filling the screen edge to edge. */
  children: ReactNode;
  className?: string;
}

/**
 * A modern Android phone, front on, around a capture of the app (owner, 11 Dec 2026: "a realistic
 * modern google pixel or ios phone"): black glass with slim even bezels, a centred punch-hole
 * camera, an aluminium frame and the power and volume keys on the right, drawn in CSS from the
 * device tokens. Apple's marketing rules forbid drawing an iPhone, so it is an Android phone in the
 * Pixel's proportions (a 20:9 screen), with no maker's mark. The keys and camera are decoration;
 * the capture inside is read as usual.
 */
export const PhoneFrame: FC<PhoneFrameProps> = ({ children, className }) => (
  <div className={className ? `${frame} ${className}` : frame} data-phone-frame="">
    <span aria-hidden="true" className={keyPower} data-phone-part="" />
    <span aria-hidden="true" className={keyVolume} data-phone-part="" />
    <div className={body}>
      <div className={screen}>{children}</div>
      <span aria-hidden="true" className={camera} data-phone-part="" />
    </div>
  </div>
);

import type { FC, ReactNode } from "react";
import { frame, screen, speaker } from "./PhoneFrame.styles";

export interface PhoneFrameProps {
  children: ReactNode;
  className?: string;
}

/**
 * A plain phone outline around a sample, for the mobile app page and band: a rounded body with a
 * small speaker slot, drawn in CSS from the theme's tokens, so it follows light and dark. It
 * draws no particular make of phone. The outline is decoration; the sample inside it is read as
 * usual.
 */
export const PhoneFrame: FC<PhoneFrameProps> = ({ children, className }) => (
  <div className={className ? `${frame} ${className}` : frame} data-phone-frame="">
    <span aria-hidden="true" className={speaker} />
    <div className={screen}>{children}</div>
  </div>
);

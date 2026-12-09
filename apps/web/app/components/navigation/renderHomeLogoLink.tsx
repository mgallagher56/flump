import type { HomeLogoLinkProps } from "@repo/ui";
import { Link } from "react-router";
import { homeLogoName } from "./renderHomeLogoLink.styles";

/**
 * Router link slot for the shared `HomeLogo` from `@repo/ui`, with the Flump name beside the mark
 * (as on the marketing site). The name is hidden from assistive tech: the link keeps its label.
 */
export const renderHomeLogoLink = ({ children, ...props }: HomeLogoLinkProps) => (
  <Link to="/" {...props}>
    {children}
    <span aria-hidden="true" className={homeLogoName()} data-testid="home-logo-name">
      Flump
    </span>
  </Link>
);

/**
 * The mark alone, for headers whose heading already names Flump (onboarding's "Set up Flump"), so
 * the name is not shown twice.
 */
export const renderHomeLogoMarkLink = (props: HomeLogoLinkProps) => <Link to="/" {...props} />;

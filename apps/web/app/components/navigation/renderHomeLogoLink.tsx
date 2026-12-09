import type { HomeLogoLinkProps } from "@repo/ui";
import { Link } from "react-router";
import { homeLogoName } from "./renderHomeLogoLink.styles";

type NamePlace = "header" | "footer";

const withName = (place: NamePlace) =>
  function renderLink({ children, ...props }: HomeLogoLinkProps) {
    return (
      <Link to="/" {...props}>
        {children}
        <span aria-hidden="true" className={homeLogoName({ place })} data-testid="home-logo-name">
          Flump
        </span>
      </Link>
    );
  };

/**
 * Router link slot for the shared `HomeLogo` from `@repo/ui`, with the Flump name beside the mark
 * (as on the marketing site), for the top bar and drawer. The name is hidden from assistive tech:
 * the link keeps its label. It steps aside where the row has no room (see the styles).
 */
export const renderHomeLogoLink = withName("header");

/** The same for the footer, whose row has room for the name from 400px. */
export const renderFooterLogoLink = withName("footer");

/**
 * The mark alone, for headers whose heading already names Flump (onboarding's "Set up Flump"), so
 * the name is not shown twice.
 */
export const renderHomeLogoMarkLink = (props: HomeLogoLinkProps) => <Link to="/" {...props} />;

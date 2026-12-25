import type { FC, ReactNode } from "react";
import { useRootUser } from "~/hooks/useRootUser";
import { SignedOutFooter } from "../SignedOutFooter/SignedOutFooter";
import { pageContent, pageFooter, pageRoot } from "./SignedOutPage.styles";

export interface SignedOutPageProps {
  children: ReactNode;
  /** `wide` for the tools index grid, as on the marketing index; `reading` for a page of words. */
  width?: "reading" | "default" | "wide";
  /** The page shows the App Store and Google Play badges, so its footer credits the stores. */
  storeBadges?: boolean;
}

/**
 * Page frame for the public `/tools` and `/learn` pages: centred content column plus the signed-out
 * footer. Signed in, the app shell draws its own footer, so this one is left out.
 */
export const SignedOutPage: FC<SignedOutPageProps> = ({
  children,
  width = "default",
  storeBadges = false,
}) => {
  const signedIn = Boolean(useRootUser());
  return (
    <div className={pageRoot({ signedIn })} data-own-footer={signedIn ? undefined : ""}>
      <div className={pageContent({ width })}>{children}</div>
      {signedIn ? null : (
        <SignedOutFooter className={pageFooter({ width })} storeBadges={storeBadges} />
      )}
    </div>
  );
};

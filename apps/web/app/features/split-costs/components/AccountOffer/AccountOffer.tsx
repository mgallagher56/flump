import { guestJoinLine, SPLIT_GUEST as COPY } from "@flump/copy/splitCosts";
import { Button, Card, Heading } from "@repo/ui";
import { StoreBadgeList } from "@repo/ui/store-badges";
import type { FC } from "react";
import { Link } from "react-router";
import { splitReturnPath } from "../../splitCosts";
import type { SharedGroupOffer } from "../../splitCosts";
import { benefitList, offerActions, offerCard, offerText } from "./AccountOffer.styles";

export interface AccountOfferProps {
  offer: SharedGroupOffer;
  /** The person the reader said they are, and that person's name, or null until they choose. */
  me: string | null;
  name: string | null;
}

/** On a shared group: a quiet way to go from looking to adding costs, and what else Flump does. */
export const AccountOffer: FC<AccountOfferProps> = ({ offer, me, name }) => {
  if (offer.kind === "join") {
    // Joining is as somebody, so there is nothing to press until a name is chosen.
    return name === null ? null : (
      <Card className={offerCard()} grain="standard" id="split-join">
        <Heading as="h2" size="md">
          {COPY.joinTitle}
        </Heading>
        <p className={offerText()}>{guestJoinLine(name)}</p>
        <Button asChild>
          <Link to={splitReturnPath(me)}>{COPY.joinButton}</Link>
        </Button>
      </Card>
    );
  }
  const benefits: ReadonlyArray<string> = offer.groups
    ? [COPY.accountGroupBenefit, ...COPY.accountBenefits]
    : COPY.accountBenefits;
  // Back to joining as the chosen name only where joining will be open to them.
  const returnTo = `returnTo=${encodeURIComponent(splitReturnPath(offer.groups ? me : null))}`;
  return (
    <Card className={offerCard()} grain="standard" id="split-join">
      <Heading as="h2" size="md">
        {offer.groups ? COPY.joinTitle : COPY.otherTitle}
      </Heading>
      <p className={offerText()}>{offer.groups ? COPY.accountLine : COPY.otherLine}</p>
      <ul aria-label={COPY.benefitsLabel} className={benefitList()}>
        {benefits.map((benefit) => (
          <li key={benefit}>{benefit}</li>
        ))}
      </ul>
      <div className={offerActions()}>
        <Button asChild variant="outline">
          <Link to={`/signup?${returnTo}`}>{COPY.accountButton}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to={`/login?${returnTo}`}>{COPY.signInButton}</Link>
        </Button>
      </div>
      <StoreBadgeList size="compact" />
    </Card>
  );
};

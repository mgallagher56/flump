import { LIVING_COSTS_HELP } from "@flump/copy/livingCosts";
import { Heading, Icon } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import type { FC } from "react";
import { Link } from "react-router";
import {
  livingCostsLink,
  livingCostsList,
  livingCostsRoot,
  livingCostsSrOnly,
  livingCostsText,
} from "./LivingCostsHelp.styles";

const { title, lead, nations, links, guide } = LIVING_COSTS_HELP;

/**
 * One quiet note with GOV.UK's pages on help with living costs and Flump's own guide. It takes no
 * props on purpose: everyone in the UK sees the same note in the same place, and no figure can
 * trigger, move or change it (advice policy R3, R4). The note counts
 * nothing; the guide counts a visit as it does from anywhere.
 */
export const LivingCostsHelp: FC = () => (
  <section aria-labelledby="living-costs-help-title" className={livingCostsRoot()}>
    <Heading as="h2" id="living-costs-help-title" size="sm">
      {title}
    </Heading>
    <p className={livingCostsText()}>
      {lead} {nations}
    </p>
    <ul className={livingCostsList()}>
      {links.map((link) => (
        <li key={link.url}>
          <a
            className={livingCostsLink()}
            href={link.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {link.label}
            <Icon icon={ExternalLink} size="sm" />
            <span className={livingCostsSrOnly()}> (opens in a new tab)</span>
          </a>
        </li>
      ))}
      <li>
        <Link className={livingCostsLink()} to={`/learn/${guide.slug}`}>
          {guide.label}
        </Link>
      </li>
    </ul>
  </section>
);

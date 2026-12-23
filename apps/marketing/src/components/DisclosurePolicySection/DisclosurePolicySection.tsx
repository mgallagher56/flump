import { BUSINESS_DETAILS } from "@flump/business-details";
import { Clock, FileText, Lock } from "lucide-react";
import type { FC } from "react";
import { StampList } from "../StampList/StampList";
import type { StampListItem } from "../StampList/StampList";
import {
  disclosureBody,
  disclosureIntro,
  disclosureLink,
  disclosurePlaceholder,
  disclosureSection,
  disclosureTitle,
} from "./DisclosurePolicySection.styles";

const contact = BUSINESS_DETAILS.securityContact.value;

const ASKS: ReadonlyArray<StampListItem> = [
  { id: "describe", icon: FileText, text: "Describe what you found and how to reproduce it." },
  { id: "time", icon: Clock, text: "Give us time to respond before sharing it." },
  {
    id: "no-harm",
    icon: Lock,
    text: "Do not access other people's data or degrade the service.",
  },
];

/**
 * Short vulnerability-disclosure policy. The contact is one line with the address as a link (the
 * placeholder stays until the domain exists, E7 D4). Makes no response-time or legal-safe-harbour
 * promise. The heading and address run across the top, with the three asks in a
 * row under them, so it does not repeat the Contact page's card beside a list (owner, 23 December
 * 2026).
 */
export const DisclosurePolicySection: FC = () => (
  <section aria-labelledby="disclosure-policy-heading" className={disclosureSection()}>
    <div className={disclosureIntro()}>
      <h2 className={disclosureTitle()} id="disclosure-policy-heading">
        Reporting a security issue
      </h2>
      <p className={disclosureBody()}>
        Email{" "}
        <a className={disclosureLink()} href={`mailto:${contact}`}>
          {contact}
        </a>
        .{" "}
        {BUSINESS_DETAILS.securityContact.isPlaceholder && (
          <span className={disclosurePlaceholder()}>Not monitored yet. </span>
        )}
        We do not run a paid bug bounty.
      </p>
    </div>
    <StampList items={ASKS} layout="across" />
  </section>
);

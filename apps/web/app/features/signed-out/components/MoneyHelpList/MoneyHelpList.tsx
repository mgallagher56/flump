import { MONEY_HELP } from "@flump/copy/moneyHelp";
import { Card, Heading, Icon, StatusBadge, VisuallyHidden } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import type { FC } from "react";
import {
  helpEntry,
  helpGroup,
  helpLink,
  helpList,
  helpNations,
  helpNotice,
  helpRoot,
  helpText,
} from "./MoneyHelpList.styles";

/**
 * The public bodies and charities that give free help with money, by topic. It takes no props on
 * purpose: every reader sees the same list in the same order, and no figure can trigger, move or
 * change it (advice policy R3, R4). Presses are not counted.
 */
export const MoneyHelpList: FC = () => (
  <div className={helpRoot()}>
    <p className={helpText()}>{MONEY_HELP.opens}</p>
    {MONEY_HELP.groups.map((group) => (
      <section aria-labelledby={`${group.id}-title`} className={helpGroup()} key={group.id}>
        <Heading as="h2" id={`${group.id}-title`} size="md">
          {group.heading}
        </Heading>
        {group.lead ? <p className={helpText()}>{group.lead}</p> : null}
        <Card grain="standard" padding="lg">
          <ul className={helpList()}>
            {group.entries.map((entry) => (
              <li className={helpEntry()} key={entry.url}>
                <a
                  className={helpLink()}
                  href={entry.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {entry.name}
                  <Icon icon={ExternalLink} size="sm" />
                  <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                </a>
                <p className={helpText()}>{entry.line}</p>
                <StatusBadge className={helpNations()}>{entry.nations}</StatusBadge>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    ))}
    <p className={helpNotice()}>
      {MONEY_HELP.notice} {MONEY_HELP.foot}
    </p>
  </div>
);

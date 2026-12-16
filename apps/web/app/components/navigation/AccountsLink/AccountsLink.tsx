import { Scale } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import { ACCOUNTS_ROUTE } from "../navConfig";
import { accountsIcon, accountsLabel, accountsLink } from "./AccountsLink.styles";

/**
 * The top bar's link to Accounts, signed in: the balances every area reads and writes. Marked as
 * the current page on the accounts list, an account's page and net worth history. Labelled as the
 * drawer's Accounts row, so the two always say the same; the label is written out from navRoomy.
 * While Accounts is not open to the person yet (rollout flags) it carries the "Coming soon" tag and
 * its page says so.
 */
const AccountsLink: FC<{ comingSoon?: boolean }> = ({ comingSoon = false }) => {
  const { t } = useTranslation();
  return (
    <NavLink
      className={accountsLink()}
      data-testid="header-accounts-link"
      id="header-accounts-link"
      to={ACCOUNTS_ROUTE}
    >
      <Icon className={accountsIcon()} icon={Scale} size="sm" />
      <span className={accountsLabel()}>{navLabel(t, "accounts")}</span>
      {comingSoon && <ComingSoonTag />}
    </NavLink>
  );
};

export default AccountsLink;

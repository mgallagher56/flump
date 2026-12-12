import { Scale } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import type { FC } from "react";
import { NavLink } from "react-router";
import { ACCOUNTS_ROUTE } from "../navConfig";
import { accountsIcon, accountsLink } from "./AccountsLink.styles";

/**
 * The top bar's link to Your accounts, signed in: the balances every area reads and writes. Marked
 * as the current page on the accounts list, an account's page and net worth history.
 */
const AccountsLink: FC = () => (
  <NavLink className={accountsLink()} to={ACCOUNTS_ROUTE}>
    <Icon className={accountsIcon()} icon={Scale} size="sm" />
    Accounts
  </NavLink>
);

export default AccountsLink;

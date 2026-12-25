import { MONEY_HELP } from "@flump/copy/moneyHelp";
import { PageHeader } from "@repo/ui";
import type { FC } from "react";
import type { MetaFunction } from "react-router";
import { MoneyHelpList } from "~/features/signed-out/components/MoneyHelpList/MoneyHelpList";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";

export const MONEY_HELP_META = [
  { title: `${MONEY_HELP.title} | Flump` },
  { name: "description", content: MONEY_HELP.metaDescription },
];

export const meta: MetaFunction = () => MONEY_HELP_META;

/** Public, like the money guides, so it reads the same signed in or out. */
export const MoneyHelpPage: FC = () => (
  <SignedOutPage width="reading">
    <PageHeader description={MONEY_HELP.intro} title={MONEY_HELP.title} />
    <MoneyHelpList />
  </SignedOutPage>
);

export default MoneyHelpPage;

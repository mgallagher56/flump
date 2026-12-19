import { PageHeader, Text } from "@repo/ui";
import { LEARN_INDEX_DESCRIPTION, LEARN_INDEX_TITLE, LEARN_NOTICE } from "@repo/ui/learn";
import type { FC } from "react";
import type { MetaFunction } from "react-router";
import { LearnGrid } from "~/features/signed-out/components/LearnGrid/LearnGrid";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";

/** The index's title and description. */
export const LEARN_INDEX_META = [
  { title: `${LEARN_INDEX_TITLE} | Flump` },
  { name: "description", content: LEARN_INDEX_DESCRIPTION },
];

export const meta: MetaFunction = () => LEARN_INDEX_META;

/**
 * The money guides index (the Learn side of Flump): h1, one line, the tiles and the guidance line.
 * Public, like the calculators, so it reads the same signed in or out.
 */
export const LearnIndex: FC = () => (
  <SignedOutPage width="wide">
    <PageHeader description={LEARN_INDEX_DESCRIPTION} title={LEARN_INDEX_TITLE} />
    <LearnGrid />
    <Text color="secondary" textStyle="body.sm">
      {LEARN_NOTICE}
    </Text>
  </SignedOutPage>
);

export default LearnIndex;

import { EXAMPLE_BAR, EXAMPLE_PICK, EXAMPLE_WORDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { ButtonLink, Card, Heading, Icon, IconTile, PageHeader, Text } from "@repo/ui";
import { ChevronRight } from "lucide-react";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";
import { EXAMPLE_VISUAL } from "../../exampleVisuals";
import {
  pickAbout,
  pickButton,
  pickCard,
  pickGrid,
  pickHeading,
  pickName,
  pickSee,
} from "./ExamplePick.styles";

/** "Pick an example": each one described before it is opened (owner, 24 December 2026). */
export const ExamplePick: FC<{ offered: ReadonlyArray<ExampleId> }> = ({ offered }) => (
  <SignedOutPage width="wide">
    <PageHeader description={EXAMPLE_PICK.introWeb} title={EXAMPLE_PICK.title} />
    <Form method="post">
      <ul className={pickGrid()}>
        {offered.map((id) => {
          const words = EXAMPLE_WORDS[id];
          const visual = EXAMPLE_VISUAL[id];
          const aboutId = `example-${id}-about`;
          return (
            <li key={id}>
              <Card className={pickCard()} elevation="interactive" grain="standard" padding="lg">
                <div className={pickName()}>
                  <IconTile icon={visual.icon} tone={visual.tone} />
                  <Heading as="h2" className={pickHeading()} size="md">
                    <button
                      aria-describedby={aboutId}
                      className={pickButton()}
                      data-focus-managed=""
                      name="example"
                      type="submit"
                      value={id}
                    >
                      {words.name}
                    </button>
                  </Heading>
                  <Icon icon={ChevronRight} size="sm" />
                </div>
                <div className={pickAbout()} id={aboutId}>
                  <Text color="secondary" textStyle="body.sm">
                    {words.description}
                  </Text>
                  <Text className={pickSee()} textStyle="body.sm">
                    {words.see}
                  </Text>
                </div>
              </Card>
            </li>
          );
        })}
        <li>
          <Card className={pickCard()} grain="standard" padding="lg" surface="subtle">
            <Heading as="h2" size="md">
              {EXAMPLE_PICK.ownTitle}
            </Heading>
            <Text color="secondary" textStyle="body.sm">
              {EXAMPLE_PICK.ownBody}
            </Text>
            <ButtonLink asChild>
              <Link to="/signup">{EXAMPLE_BAR.createAccount}</Link>
            </ButtonLink>
          </Card>
        </li>
      </ul>
    </Form>
  </SignedOutPage>
);

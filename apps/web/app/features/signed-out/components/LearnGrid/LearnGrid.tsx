import { Card, Heading, Icon, IconTile, Text } from "@repo/ui";
import { LEARN_GUIDES } from "@repo/ui/learn";
import type { LearnGuideEntry } from "@repo/ui/learn";
import { LEARN_ICONS } from "@repo/ui/learn/icons";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { Link as RouterLink } from "react-router";
import { toolsGrid } from "../ToolsGrid/ToolsGrid.styles";
import { tileCard, tileCta, tileLink, tileTitle } from "../ToolTile/ToolTile.styles";

export interface LearnGridProps {
  guides?: ReadonlyArray<LearnGuideEntry>;
}

/**
 * The money guides as equal tiles in display order, the same tile as a calculator's, so no guide
 * is featured and nothing is ordered by the reader's situation (advice boundary R4).
 */
export const LearnGrid: FC<LearnGridProps> = ({ guides = LEARN_GUIDES }) => (
  <ul aria-label="Money guides" className={toolsGrid()}>
    {guides.map((guide) => (
      <li key={guide.slug}>
        <RouterLink className={tileLink()} to={`/learn/${guide.slug}`}>
          <Card
            as="article"
            className={tileCard()}
            elevation="interactive"
            grain="standard"
            padding="lg"
          >
            <IconTile domain={guide.domain} icon={LEARN_ICONS[guide.icon]} />
            <Heading as="h2" className={tileTitle()} size="md">
              {guide.title}
            </Heading>
            <Text color="secondary" textStyle="body.sm">
              {guide.description}
            </Text>
            <span className={tileCta()}>
              Read the guide <Icon icon={ArrowRight} size="sm" />
            </span>
          </Card>
        </RouterLink>
      </li>
    ))}
  </ul>
);

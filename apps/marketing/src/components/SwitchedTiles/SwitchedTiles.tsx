import { Card, ExampleTag } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { EXAMPLE_TILE_PARTS, EXAMPLE_TWO } from "../../utils/forTwoExample";
import { EXAMPLE_TRIP } from "../../utils/groupExpensesExample";
import { formatGbp } from "../../utils/pounds";
import { EXAMPLE_HOURS, hoursInWords } from "../../utils/selfEmployedExample";
import { openPages } from "../../utils/switchedPages";
import type { SwitchedPage, SwitchedPageName } from "../../utils/switchedPages";
import { BalanceBars } from "../BalanceBars/BalanceBars";
import { BarChart } from "../BarChart/BarChart";
import { featureLink, featureName, featureText } from "../HomeFeatures/HomeFeatures.styles";
import { SplitBar } from "../SplitBar/SplitBar";
import { figure, figureLabel, tag, tile, tilePicture, tiles, words } from "./SwitchedTiles.styles";

/** Each page's tile. The type checker asks for one as soon as a page is added. */
const TILES: Record<SwitchedPageName, { text: string; picture: ReactNode }> = {
  SelfEmployedPage: {
    text: "Log your hours, make your invoices and see an estimate of your tax bill.",
    picture: (
      <BarChart bars={EXAMPLE_HOURS} format={hoursInWords} label="Hours in a week" tone="sky" />
    ),
  },
  GroupExpensesPage: {
    text: "Share the costs of a trip or a home and see who owes what. It is always free to use.",
    picture: <BalanceBars balances={EXAMPLE_TRIP.balances} label="Who owes what" />,
  },
  ForTwoPage: {
    text: "See the costs you choose to share in one budget.",
    picture: (
      <div>
        <p className={figureLabel}>Shared costs a month</p>
        <p className={figure}>{formatGbp(EXAMPLE_TWO.total)}</p>
        <SplitBar format={formatGbp} label="Shared costs a month" parts={EXAMPLE_TILE_PARTS} />
      </div>
    ),
  },
};

/** The three layouts of the row. More tiles than three wrap in threes. */
const columnsFor = (count: number) => (count === 1 ? 1 : count === 2 ? 2 : 3);

export interface SwitchedTilesProps {
  pages?: ReadonlyArray<SwitchedPage>;
}

/**
 * The home page's tiles for features with their own rollout switch, under the five areas and
 * Connect AI: one tile a feature that is open, each with an example picture drawn from its page.
 * One tile fills the row with its picture beside its words, two halve it, three share it. With
 * none open there is nothing here.
 */
export const SwitchedTiles: FC<SwitchedTilesProps> = ({ pages = openPages() }) => {
  if (pages.length === 0) {
    return null;
  }
  const count = columnsFor(pages.length);
  return (
    <ul aria-label="More Flump features" className={tiles({ count })} data-tiles={count}>
      {pages.map(({ page, path, name }) => (
        <li key={path}>
          <Card
            className={tile({ wide: count === 1 })}
            material="glass"
            padding="none"
            radius="tray"
          >
            <div className={tilePicture}>
              <div className={tag}>
                <ExampleTag variant="paper" />
              </div>
              {TILES[page].picture}
            </div>
            <div className={words}>
              <h3 className={featureName}>
                <Link className={featureLink} to={path}>
                  {name}
                </Link>
              </h3>
              <p className={featureText}>{TILES[page].text}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
};

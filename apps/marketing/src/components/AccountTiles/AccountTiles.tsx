import { ExampleTag } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { BubbleField } from "../BubbleField/BubbleField";
import { CountUpFigure } from "../CountUpFigure/CountUpFigure";
import { formatGbp } from "../CountUpFigure/figureFormats";
import * as s from "./AccountTiles.styles";

export interface AccountTile {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  /** True for what you owe. */
  readonly owed: boolean;
}

export interface AccountTilesProps {
  tiles: ReadonlyArray<AccountTile>;
  /** Net worth: what you have minus what you owe. */
  netWorth: number;
}

/** The two small headings the tiles sit under, what you have first (owner, 16 December 2026). */
const GROUPS = [
  { key: "have", heading: "What you have", owed: false },
  { key: "owe", heading: "What you owe", owed: true },
] as const;

/**
 * The accounts tiles, one of the two approved set pieces (STYLE-GUIDE 11.2), from prototype 11's
 * `AccountsVisual`: sample accounts as small glass cards under two small headings, "What you
 * have" and "What you owe", and the net worth they add up to, tagged "Example". It renders laid
 * out (MK1); `dealInMoment` deals the cards from one pile to their places once, what you have
 * first, while the net worth counts through the running total (MK13). A group with no tiles is
 * left out.
 */
export const AccountTiles: FC<AccountTilesProps> = ({ tiles, netWorth }) => {
  const id = useId();
  return (
    <div className={s.wrap} data-account-tiles="">
      <BubbleField fit="sample" layout="a" />
      <div className={s.body}>
        <div className={s.deck} data-deck="">
          {GROUPS.map((group) => {
            const groupTiles = tiles.filter((tile) => tile.owed === group.owed);
            if (groupTiles.length === 0) {
              return null;
            }
            const headingId = `${id}-${group.key}`;
            return (
              <div className={s.group} key={group.key}>
                <p className={s.groupHeading} id={headingId}>
                  {group.heading}
                </p>
                <ul aria-labelledby={headingId} className={s.groupList} data-group={group.key}>
                  {groupTiles.map((tile) => (
                    <li
                      className={s.deal}
                      data-deal=""
                      data-signed={tile.owed ? -tile.amount : tile.amount}
                      key={tile.id}
                    >
                      <div className={s.card}>
                        <span className={s.cardName}>{tile.name}</span>
                        <span className={s.cardAmount}>{formatGbp(tile.amount)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className={s.total}>
          <p className={s.totalLabel}>
            Net worth <ExampleTag variant="paper" />
          </p>
          <p className={s.totalFigure}>
            <CountUpFigure data-testid="account-tiles-net-worth" format="gbp100" value={netWorth} />
          </p>
          <p className={s.caption}>What you have minus what you owe.</p>
        </div>
      </div>
    </div>
  );
};

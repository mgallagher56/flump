import { homeGridSpans } from "@flump/copy/homeGrid";
import type { Meta, StoryObj } from "@storybook/react";
import { EXTRA_CARD_VIEWS, extraCardView } from "../../homeExtraCardsTestData";
import { boardGrid, boardRoom, boardSlot } from "../HomeBoard/HomeBoard.styles";
import { ExtraCard } from "./ExtraCard";

const meta: Meta<typeof ExtraCard> = {
  title: "3. Patterns/Dashboard/ExtraCard",
  component: ExtraCard,
  parameters: { layout: "padded" },
  args: { view: extraCardView("billsAhead") },
};

export default meta;
type Story = StoryObj<typeof ExtraCard>;

export const Default: Story = {};

/** Every card a person can add and one that follows an account, laid out as on Home. */
export const Every: Story = {
  render: () => {
    const items = EXTRA_CARD_VIEWS.map(({ item }) => ({
      key: item,
      isChart: false,
      isWide: false,
    }));
    const narrow = homeGridSpans(items, 2, true);
    const two = homeGridSpans(items, 2);
    const three = homeGridSpans(items, 3);
    return (
      <div className={boardRoom()}>
        <ul className={boardGrid()}>
          {EXTRA_CARD_VIEWS.map((view, i) => (
            <li
              className={boardSlot({
                narrowColumns: narrow[i]?.columns,
                narrowRows: narrow[i]?.rows,
                twoColumns: two[i]?.columns,
                twoRows: two[i]?.rows,
                threeColumns: three[i]?.columns,
                threeRows: three[i]?.rows,
              })}
              key={view.item}
            >
              <ExtraCard view={view} />
            </li>
          ))}
        </ul>
      </div>
    );
  },
};

export const EveryDark: Story = { ...Every, globals: { theme: "dark" } };

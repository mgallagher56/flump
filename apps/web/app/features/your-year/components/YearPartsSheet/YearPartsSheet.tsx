import { YOUR_YEAR_PARTS } from "@flump/api-contract";
import { YOUR_YEAR, YOUR_YEAR_PART_COPY } from "@flump/copy/yourYear";
import { Button, Checkbox, InlineAlert, Sheet } from "@repo/ui";
import type { FC } from "react";
import type { YourYearParts } from "../../useYourYearParts";
import { partList, sheetBody, sheetRule } from "./YearPartsSheet.styles";

export interface YearPartsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parts: YourYearParts;
}

/** "Choose what shows here": a tick for each part of "Your year". Each choice saves at once. */
export const YearPartsSheet: FC<YearPartsSheetProps> = ({ open, onOpenChange, parts }) => (
  <Sheet
    footer={
      <Button id="year-parts-done" onClick={() => onOpenChange(false)} size="sm" variant="primary">
        {YOUR_YEAR.done}
      </Button>
    }
    id="year-parts-sheet"
    onOpenChange={onOpenChange}
    open={open}
    title={YOUR_YEAR.choose}
  >
    <div className={sheetBody()}>
      <p className={sheetRule()}>{YOUR_YEAR.chooseRule}</p>
      {parts.error ? <InlineAlert tone="danger">{parts.error}</InlineAlert> : null}
      <ul className={partList()}>
        {YOUR_YEAR_PARTS.map((part) => {
          const { label, description } = YOUR_YEAR_PART_COPY[part];
          return (
            <li key={part}>
              <Checkbox
                checked={parts.shown.includes(part)}
                hint={description}
                id={`year-part-${part}`}
                label={label}
                onChange={(e) => parts.onChange(part, e.target.checked)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  </Sheet>
);

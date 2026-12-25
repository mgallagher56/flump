import { HOME_CHARTS } from "@flump/copy/homeCharts";
import type { HomeChartTable as TableWords } from "@flump/copy/homeCharts";
import { Button, Table, TBody, Td, Th, THead, useTableSort } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";

export interface HomeChartTableProps {
  caption: string;
  table: TableWords;
  /** Show this many rows, with a button for the rest. */
  limit?: number;
  id: string;
}

/** A chart's figures as a table that sorts from its headers (UX C11). */
export const HomeChartTable: FC<HomeChartTableProps> = ({ caption, table, limit, id }) => {
  const [showsAll, setShowsAll] = useState(false);
  const { sortedRows, getSortProps } = useTableSort({
    rows: table.rows,
    columns: Object.fromEntries(
      table.columns.map(({ figure }, i) => [
        `${i}`,
        {
          value: (row: TableWords["rows"][number]) => row.cells[i]?.sort,
          firstDirection: figure ? ("desc" as const) : ("asc" as const),
        },
      ]),
    ),
  });
  const isLong = limit !== undefined && sortedRows.length > limit;
  const rows = isLong && !showsAll ? sortedRows.slice(0, limit) : sortedRows;
  return (
    <>
      <Table caption={caption}>
        <THead>
          <tr>
            {table.columns.map(({ label, figure }, i) => (
              <Th key={label} numeric={figure} {...getSortProps(`${i}`)}>
                {label}
              </Th>
            ))}
          </tr>
        </THead>
        <TBody>
          {rows.map(({ id, cells }) => (
            <tr key={id}>
              {cells.map(({ text }, i) =>
                i === 0 ? (
                  <Th key={table.columns[i]?.label} scope="row">
                    {text}
                  </Th>
                ) : (
                  <Td key={table.columns[i]?.label} numeric={table.columns[i]?.figure}>
                    {text}
                  </Td>
                ),
              )}
            </tr>
          ))}
        </TBody>
      </Table>
      {isLong ? (
        <Button
          data-testid={`${id}-all-rows`}
          id={`${id}-all-rows`}
          size="sm"
          variant="link"
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? HOME_CHARTS.showFewer : HOME_CHARTS.showAll(sortedRows.length)}
        </Button>
      ) : null}
    </>
  );
};

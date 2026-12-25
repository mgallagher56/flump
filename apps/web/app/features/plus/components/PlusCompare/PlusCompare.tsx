import { PLUS_PAGE, plusCompareRows } from "@flump/copy/plusBenefits";
import type { PlusBenefitsOn, PlusCompareRow } from "@flump/copy/plusBenefits";
import { CircleCheck } from "@flump/icons/web";
import {
  Button,
  Card,
  Heading,
  Icon,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  VisuallyHidden,
} from "@repo/ui";
import type { FC } from "react";
import { plusPriceLine } from "~/features/plus/plusPlans";
import { PLUS_ORDER_ID } from "../PlusBuyBar/PlusBuyBar";
import {
  compareBuy,
  compareCard,
  compareGroup,
  compareName,
  comparePrice,
  compareTick,
  plusColumn,
} from "./PlusCompare.styles";

const Has: FC<{ value: string | boolean }> = ({ value }) =>
  typeof value === "string" ? (
    value
  ) : value ? (
    <>
      <Icon className={compareTick()} icon={CircleCheck} size="md" />
      <VisuallyHidden>{PLUS_PAGE.included}</VisuallyHidden>
    </>
  ) : (
    <>
      <span aria-hidden="true">–</span>
      <VisuallyHidden>{PLUS_PAGE.notIncluded}</VisuallyHidden>
    </>
  );

const Row: FC<PlusCompareRow> = ({ name, free, plus }) => (
  <Tr>
    <Th bare className={compareName()} scope="row">
      {name}
    </Th>
    <Td align="center">
      <Has value={free} />
    </Td>
    <Td align="center" className={plusColumn()}>
      <Has value={plus} />
    </Td>
  </Tr>
);

/** The free plan and Plus side by side. */
export const PlusCompare: FC<{ on: PlusBenefitsOn; canBuy: boolean }> = ({ on, canBuy }) => {
  const { everyone, work } = plusCompareRows(on);
  return (
    <>
      <Heading as="h2" id="plus-compare-title" size="xl">
        {PLUS_PAGE.compare}
      </Heading>
      <Card grain="standard" className={compareCard()} padding="none">
        <Table
          appearance="soft"
          caption={PLUS_PAGE.compare}
          data-testid="plus-compare"
          id="plus-compare"
        >
          <THead>
            <Tr>
              <Th>
                <VisuallyHidden>What you get</VisuallyHidden>
              </Th>
              <Th align="center">
                Flump <span className={comparePrice()}>{PLUS_PAGE.free}</span>
              </Th>
              <Th align="center">
                Flump Plus <span className={comparePrice()}>{plusPriceLine("monthly")}</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {everyone.map((row) => (
              <Row key={row.name} {...row} />
            ))}
            {work.length > 0 ? (
              <Tr>
                <Th bare className={compareGroup()} colSpan={3} scope="colgroup">
                  {PLUS_PAGE.work.title}
                </Th>
              </Tr>
            ) : null}
            {work.map((row) => (
              <Row key={row.name} {...row} />
            ))}
          </TBody>
        </Table>
      </Card>
      {canBuy ? (
        <div className={compareBuy()}>
          <Button asChild>
            <a href={`#${PLUS_ORDER_ID}`}>{PLUS_PAGE.get}</a>
          </Button>
        </div>
      ) : null}
    </>
  );
};

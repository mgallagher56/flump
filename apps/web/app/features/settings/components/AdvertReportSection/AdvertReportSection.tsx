import type { AdvertReportResponse } from "@flump/api-contract";
import { ChartColumn } from "@flump/icons/web";
import { Card, PageSection, Table, TBody, Td, Th, THead, Tr } from "@repo/ui";
import type { FC } from "react";
import { sectionCard } from "~/features/settings/settings.styles";
import { reportNote, reportTable } from "./AdvertReportSection.styles";

export interface AdvertReportSectionProps {
  /** One line for each advert; null when the counts could not be read. */
  adverts: AdvertReportResponse["adverts"] | null;
}

const count = (n: number): string => n.toLocaleString("en-GB");

/** For an admin: how many accounts each advert brought, and how far those people got. */
export const AdvertReportSection: FC<AdvertReportSectionProps> = ({ adverts }) => (
  <PageSection
    description='Only you see this. It leaves out people who pressed "Reject", people who removed the name in Settings and people whose browser asks sites not to track them.'
    icon={ChartColumn}
    id="settings-advert-report"
    title="Adverts"
    tone="sky"
  >
    <Card grain="standard" className={sectionCard()}>
      {adverts === null ? (
        <p className={reportNote()}>We could not load the counts. Reload the page to try again.</p>
      ) : adverts.length === 0 ? (
        <p className={reportNote()}>Nobody has created an account from an advert yet.</p>
      ) : (
        <Table caption="What each advert brought" className={reportTable()} stacked>
          <THead>
            <Tr>
              <Th>Advert</Th>
              <Th numeric>Accounts</Th>
              <Th numeric>Finished set-up</Th>
              <Th numeric>Paying now</Th>
            </Tr>
          </THead>
          <TBody>
            {adverts.map((row) => (
              <Tr key={row.advert}>
                <Td label="Advert">{row.advert}</Td>
                <Td label="Accounts" numeric>
                  {count(row.accounts)}
                </Td>
                <Td label="Finished set-up" numeric>
                  {count(row.setUps)}
                </Td>
                <Td label="Paying now" numeric>
                  {count(row.paying)}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  </PageSection>
);

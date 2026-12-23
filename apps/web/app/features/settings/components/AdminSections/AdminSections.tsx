import type { AdvertReportResponse } from "@flump/api-contract";
import { ListChecks } from "@flump/icons/web";
import { Button, Card, PageSection } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import { Link, useFetcher } from "react-router";
import { sectionCard } from "~/components/structure/sectionLayout.styles";
import { LegalNoticeSection } from "~/features/settings/components/LegalNoticeSection/LegalNoticeSection";
import { LEGAL_NOTICES_INTENT } from "~/features/settings/legalNotices";
import type { LegalNoticesActionData } from "~/features/settings/legalNotices";
import { buttonRow } from "./AdminSections.styles";

const AdvertReportSection = lazy(async () => {
  const module =
    await import("~/features/settings/components/AdvertReportSection/AdvertReportSection");
  return { default: module.AdvertReportSection };
});

export interface AdminSectionsProps {
  advertReport?: AdvertReportResponse["adverts"] | null;
}

export const AdminSections: FC<AdminSectionsProps> = ({ advertReport }) => (
  <>
    <PageSection
      description="Only you see this. Read the feedback people send and switch areas on in stages."
      icon={ListChecks}
      id="settings-feedback-rollout"
      title="Feedback and rollout"
      tone="teal"
    >
      <Card grain="standard" className={cx(sectionCard(), buttonRow())}>
        <Button asChild variant="outline">
          <Link to="/app/feedback">Open feedback inbox</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/app/features">Manage rollout</Link>
        </Button>
      </Card>
    </PageSection>
    {advertReport === undefined ? null : (
      <Suspense fallback={null}>
        <AdvertReportSection adverts={advertReport} />
      </Suspense>
    )}
    <LegalNoticeSettings />
  </>
);

const LegalNoticeSettings: FC = () => {
  const fetcher = useFetcher<LegalNoticesActionData>();
  const submit = (document: string, dryRun: boolean) => {
    void fetcher.submit(
      { intent: LEGAL_NOTICES_INTENT, document, dryRun: String(dryRun) },
      { method: "post" },
    );
  };
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;
  return (
    <LegalNoticeSection
      error={answer && "error" in answer ? answer.error : null}
      pending={fetcher.state !== "idle"}
      result={answer && "result" in answer ? answer.result : null}
      onCheck={(document) => submit(document, true)}
      onSend={(document) => submit(document, false)}
    />
  );
};

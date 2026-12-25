import type { FC } from "react";
import { TERMS_ACCEPTANCE_PATH } from "~/features/legal/terms";
import { DataExportSection } from "~/features/settings/components/DataExportSection/DataExportSection";
import type { DataExportSectionProps } from "~/features/settings/components/DataExportSection/DataExportSection";
import { DeleteAccountSection } from "~/features/settings/components/DeleteAccountSection/DeleteAccountSection";
import { useDeleteAccount } from "~/features/settings/hooks/useDeleteAccount";

export interface TermsDataActionsProps {
  /** Whether the account has anything to download (the server's answer). */
  offerDownload: boolean;
  /** Injected for tests and stories; defaults to the real download. */
  download?: DataExportSectionProps["download"];
}

/**
 * Download and delete on the terms acceptance page, for a person who does not agree. Deletion
 * comes back to the acceptance page after a re-sign-in. Its own module so the page loads it apart
 * from the rest (the delete flow and its dialog are drawn for few people; web weight, 21 Dec 2026).
 */
export const TermsDataActions: FC<TermsDataActionsProps> = ({ download, offerDownload }) => {
  const { status, submit } = useDeleteAccount();
  return (
    <>
      {offerDownload ? <DataExportSection download={download} /> : null}
      <DeleteAccountSection
        status={status}
        onConfirm={submit}
        reauthReturnPath={TERMS_ACCEPTANCE_PATH}
        offerBusiness={false}
        offerDownload={offerDownload}
      />
    </>
  );
};

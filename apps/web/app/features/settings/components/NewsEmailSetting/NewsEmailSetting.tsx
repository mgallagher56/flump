import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { NEWS_EMAILS, SAVE } from "@flump/copy/settings";
import { Mail } from "@flump/icons/web";
import { Card, PageSection, Switch } from "@repo/ui";
import type { FC } from "react";
import { statusText } from "~/components/structure/sectionLayout.styles";
import { newsCard } from "./NewsEmailSetting.styles";

export interface NewsEmailSettingProps {
  /** Whether the person gets news and offers, as saved (or as being saved). */
  subscribed: boolean;
  /** A change is on its way to the server. */
  pending: boolean;
  /** Why the last change did not save, or null: the switch shows the saved state again. */
  failure: "unverified" | "failed" | null;
  onToggle: (subscribed: boolean) => void;
}

/**
 * News and offers by email in Settings: off until the person turns it on, and always there to turn
 * off for someone who gets them. The label and hint are the consent wording, kept in one place
 * (NEWS_EMAIL_CONSENT) with its version, which the save sends. Saves as soon as it changes.
 */
export const NewsEmailSetting: FC<NewsEmailSettingProps> = ({
  subscribed,
  pending,
  failure,
  onToggle,
}) => (
  <PageSection
    headingId="news-emails-heading"
    icon={Mail}
    id="settings-news-emails"
    title={NEWS_EMAILS.title}
    tone="accent"
  >
    <Card className={newsCard()} grain="standard">
      <Switch
        checked={subscribed}
        disabled={pending}
        hint={NEWS_EMAIL_CONSENT.hint}
        id="news-emails-switch"
        label={NEWS_EMAIL_CONSENT.label}
        onChange={(event) => onToggle(event.currentTarget.checked)}
      />
      {failure ? (
        <p
          className={statusText({ tone: "danger" })}
          data-testid="news-emails-error"
          id="news-emails-error"
          role="alert"
        >
          {failure === "unverified" ? NEWS_EMAILS.unverified : SAVE.failed}
        </p>
      ) : null}
    </Card>
  </PageSection>
);

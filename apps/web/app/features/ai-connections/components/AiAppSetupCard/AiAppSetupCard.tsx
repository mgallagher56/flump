import { AI_APP_FORM, AI_APP_SETUP, aiAppGuides } from "@flump/copy/aiAppSetup";
import { AI_CONNECTIONS } from "@flump/copy/connectAi";
import { Bot, Copy } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleDrawer,
  CollapsibleSection,
  controlProps,
  FormField,
  Icon,
  Select,
  useOptionalToast,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { sectionCard } from "~/components/structure/sectionLayout.styles";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { setupLink } from "../McpConnectionCard/McpConnectionCard.styles";
import {
  boxes,
  boxesTitle,
  boxList,
  copyRow,
  line,
  picker,
  plainList,
  stepList,
} from "./AiAppSetupCard.styles";

export interface AiAppSetupCardProps {
  /** The address an AI app connects to. */
  serverUrl: string;
  /** The public Connect AI page. */
  guideUrl?: string;
  /** Beside the heading: the set-up step this section is. */
  titleAddon?: ReactNode;
  /** Whether the steps show; the section closes to its heading. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NewTabLink: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
  // oxlint-disable-next-line react/jsx-no-target-blank -- noopener blocks window.opener; the origin referrer stays for our own marketing site's analytics.
  <a className={setupLink()} href={href} rel="noopener" target="_blank">
    {children}
    <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
  </a>
);

/** Text to copy, whole on the page as well, so it can still be selected without a clipboard. */
const CopyText: FC<{ text: string; label: string; done: string; testId: string }> = ({
  text,
  label,
  done,
  testId,
}) => {
  const toast = useOptionalToast()?.toast;
  return (
    <div className={copyRow()}>
      <code data-testid={testId} id={testId}>
        {text}
      </code>
      <Button
        aria-label={label}
        size="sm"
        type="button"
        variant="outline"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(text)
            .then(() => toast?.({ title: done, tone: "positive" }))
            .catch(() => toast?.({ title: AI_CONNECTIONS.clipboardFailed, tone: "danger" }));
        }}
      >
        <Icon icon={Copy} size="sm" stamp="small" />
        {AI_APP_SETUP.copy}
      </Button>
    </div>
  );
};

/**
 * Step 2 of connecting an AI app (owner, 24 December 2026): the person picks their app and sees its
 * own steps, the address to copy and what goes in each box of its form. Signing in from the app
 * then makes it show in Connected apps, where it is approved.
 */
export const AiAppSetupCard: FC<AiAppSetupCardProps> = ({
  serverUrl,
  guideUrl,
  titleAddon,
  open,
  onOpenChange,
}) => {
  const guides = useMemo(() => aiAppGuides(serverUrl), [serverUrl]);
  const [chosen, setChosen] = useState<string>("claude");
  const guide = guides.find((g) => g.id === chosen);

  return (
    <CollapsibleSection
      description={AI_APP_SETUP.description}
      headingId="ai-app-setup-heading"
      icon={Bot}
      id="ai-app-setup"
      title={AI_APP_SETUP.title}
      open={open}
      titleAddon={titleAddon}
      tone="sky"
      onOpenChange={onOpenChange}
    >
      <Card grain="standard" className={sectionCard()}>
        <PlusPrompt kind="connectAi" />

        <FormField className={picker()} id="ai-app" label={AI_APP_SETUP.appLabel}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={guides.map((g) => ({ value: g.id, label: g.name }))}
              value={chosen}
              onChange={(e) => setChosen(e.target.value)}
            />
          )}
        </FormField>

        {guide?.availability ? (
          <p className={line()} data-testid="ai-app-availability" id="ai-app-availability">
            {guide.availability}
          </p>
        ) : null}

        <ol className={stepList()} data-testid="ai-app-steps" id="ai-app-steps">
          {guide?.steps.map((step) => (
            <li key={step.text}>
              {step.text}
              {step.copy ? (
                <CopyText
                  done={AI_APP_SETUP.stepCopied}
                  label={AI_APP_SETUP.copyStep}
                  testId="ai-app-step-copy"
                  text={step.copy}
                />
              ) : null}
            </li>
          ))}
          <li>{AI_APP_SETUP.next}</li>
        </ol>

        {guide?.form ? (
          <div className={boxes()}>
            <h3 className={boxesTitle()}>{AI_APP_FORM.title}</h3>
            <dl className={boxList()} data-testid="ai-app-form" id="ai-app-form">
              <dt>{AI_APP_FORM.addressLabel}</dt>
              <dd>
                <CopyText
                  done={AI_APP_SETUP.addressCopied}
                  label={AI_APP_SETUP.copyAddress}
                  testId="mcp-server-url"
                  text={serverUrl}
                />
              </dd>
              {AI_APP_FORM.rows.map((row) => (
                <FormRow key={row.term} {...row} />
              ))}
            </dl>
          </div>
        ) : null}

        {guide?.help ? <NewTabLink href={guide.help.href}>{guide.help.label}</NewTabLink> : null}
        <p className={line()}>{AI_APP_SETUP.checked}</p>

        <CollapsibleDrawer title={AI_APP_SETUP.problemsTitle} variant="quiet">
          <ul className={plainList()}>
            {AI_APP_SETUP.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </CollapsibleDrawer>
        <CollapsibleDrawer title={AI_APP_SETUP.factsTitle} variant="quiet">
          <ul className={plainList()} data-testid="ai-connection-facts" id="ai-connection-facts">
            {AI_CONNECTIONS.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </CollapsibleDrawer>
        {guideUrl ? <NewTabLink href={guideUrl}>{AI_APP_SETUP.guideLink}</NewTabLink> : null}
      </Card>
    </CollapsibleSection>
  );
};

const FormRow: FC<{ term: string; value: string }> = ({ term, value }) => (
  <>
    <dt>{term}</dt>
    <dd>{value}</dd>
  </>
);

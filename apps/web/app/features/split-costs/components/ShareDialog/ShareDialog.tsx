import { SPLIT_SHARE as COPY, splitShareText } from "@flump/copy/splitCosts";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  LiveRegion,
  TextInput,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { SaveState } from "~/hooks/useIntentSave";
import { SPLIT_LINK_ROUTE } from "../../splitCosts";
import { shareInput, shareRow, shareStack, shareText } from "./ShareDialog.styles";

export interface ShareDialogProps {
  open: boolean;
  /** The group's name, for the message that goes with the link. */
  group: string;
  /** The link's secret, or null while there is no link. */
  token: string | null;
  state: SaveState;
  onClose: () => void;
  onMake: () => void;
  onTurnOff: () => void;
}

/** The group's one link: make it, copy it or send it with the device's own share sheet. */
export const ShareDialog: FC<ShareDialogProps> = ({ open, onClose, ...rest }) => (
  <Dialog
    id="split-share"
    open={open}
    size="md"
    title={COPY.title}
    onOpenChange={(next) => !next && onClose()}
  >
    {open ? <ShareForm {...rest} onClose={onClose} /> : null}
  </Dialog>
);

const ShareForm: FC<Omit<ShareDialogProps, "open">> = ({
  group,
  token,
  state,
  onClose,
  onMake,
  onTurnOff,
}) => {
  const [copy, setCopy] = useState<"copied" | "failed" | null>(null);
  // Drawn only once it is opened, so there is always a browser here.
  const link = token === null ? null : `${window.location.origin}${SPLIT_LINK_ROUTE}/${token}`;
  // The new link takes the focus, so a screen reader says it is there and it is ready to copy.
  const linkRef = useRef<HTMLInputElement>(null);
  const [hadLink] = useState(link !== null);
  const isNew = !hadLink && link !== null;
  useEffect(() => {
    if (isNew) {
      linkRef.current?.focus();
    }
  }, [isNew]);
  const canSend = typeof navigator.share === "function";

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };
  // Closing the share sheet without choosing anything rejects, and there is nothing to say then.
  const sendLink = (url: string) =>
    navigator.share({ title: group, text: splitShareText(group), url }).catch(() => undefined);

  return (
    <div className={shareStack()}>
      <p className={shareText()}>{COPY.description}</p>
      {link === null ? null : (
        <>
          <FormField hint={COPY.sendHint} id="split-share-link" label={COPY.link}>
            {(field) => (
              <div className={shareRow()}>
                <TextInput
                  {...controlProps(field)}
                  ref={linkRef}
                  readOnly
                  className={shareInput()}
                  value={link}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type="button" onClick={() => void copyLink(link)}>
                  {copy === "copied" ? COPY.copied : COPY.copy}
                </Button>
                {canSend ? (
                  <Button type="button" variant="outline" onClick={() => void sendLink(link)}>
                    {COPY.send}
                  </Button>
                ) : null}
              </div>
            )}
          </FormField>
          {copy === "failed" ? <InlineAlert tone="warning">{COPY.copyFailed}</InlineAlert> : null}
          <LiveRegion
            announceInitial
            visuallyHidden
            debounceMs={0}
            message={copy === "copied" ? COPY.copiedSaid : ""}
            politeness="polite"
          />
        </>
      )}
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          link === null ? undefined : (
            <Button type="button" variant="dangerSubtle" onClick={onTurnOff}>
              {COPY.turnOff}
            </Button>
          )
        }
      >
        <Button type="button" variant="ghost" onClick={onClose}>
          {COPY.close}
        </Button>
        {link === null ? (
          <Button pending={state.saving} type="button" onClick={onMake}>
            {COPY.make}
          </Button>
        ) : null}
      </FormActions>
    </div>
  );
};

import type {
  ReceiptReading,
  ReceiptReadingSource,
  ReceiptReadingStatusResponse,
} from "@flump/api-contract";
import { RECEIPT_READING, receiptUnreadLine } from "@flump/copy/receiptReading";
import { Button, LiveRegion } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useOnline } from "~/features/ask/useOnline";
import { BackendError, isAreaClosed } from "~/services/backend-error";
import { isReceiptConsentRequired } from "../../receiptReading";
import type { ReceiptReadingClient } from "../../receiptReading";
import { receiptReaderRecipe } from "./ReceiptReader.styles";

export interface ReceiptReaderProps {
  /** The chosen receipt, ready to send (an image already made smaller, with no metadata). */
  file: File;
  source: ReceiptReadingSource;
  client: ReceiptReadingClient;
  /** Whether a read is on its way, so the form can wait for it before saving. */
  onReadingChange: (reading: boolean) => void;
  /** Puts what was read into the form, and returns the line that says what was filled in. */
  onRead: (reading: ReceiptReading) => string;
}

type View = "ready" | "consent" | "turning-on" | "reading" | "closed";

const ROOT_ID = "receipt-reader";
const FILL_ID = "receipt-reader-fill";
const CONSENT_HEADING_ID = "receipt-reader-consent";

/** The line for a call that failed. A 429 is refused before the file is looked at. */
function failureLine(error: unknown): string {
  const status = error instanceof BackendError ? error.status : undefined;
  if (status === 401) {
    return RECEIPT_READING.failed.sessionEnded;
  }
  return status === 429 ? RECEIPT_READING.failed.rateLimited : RECEIPT_READING.failed.noReply;
}

/**
 * "Fill in from receipt": sends the chosen receipt to be read, on a press only, and hands what
 * was read to the form. A first press asks for consent in place, and nothing is sent before it.
 * Shown once the backend says receipt reading is open to this person. A PDF is not read, and a line
 * says so. Removing the receipt, or
 * closing the form, unmounts this and drops a read still on its way.
 */
export const ReceiptReader: FC<ReceiptReaderProps> = ({
  file,
  source,
  client,
  onReadingChange,
  onRead,
}) => {
  const classes = receiptReaderRecipe();
  const online = useOnline();
  const [status, setStatus] = useState<ReceiptReadingStatusResponse | null>(null);
  const [view, setView] = useState<View>("ready");
  const [message, setMessage] = useState("");
  // Aborts whatever is on its way when this goes; also set synchronously on a press, so a second
  // press in the same frame does nothing.
  const inFlight = useRef<AbortController | null>(null);
  // Where focus goes once the next view has rendered.
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    if (status || !online) {
      return;
    }
    const controller = new AbortController();
    client
      .status(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, online, status]);

  useEffect(
    () => () => {
      inFlight.current?.abort();
    },
    [],
  );

  useEffect(() => {
    const id = focusNext.current;
    focusNext.current = null;
    if (id) {
      document.getElementById(id)?.focus();
    }
  }, [view]);

  const sending = view === "turning-on" || view === "reading";
  useEffect(() => {
    if (!sending) {
      return;
    }
    onReadingChange(true);
    return () => onReadingChange(false);
  }, [sending, onReadingChange]);

  const show = (next: View, focus: string) => {
    focusNext.current = focus;
    setView(next);
  };

  const read = async (controller: AbortController) => {
    setMessage("");
    show("reading", FILL_ID);
    let line: string;
    try {
      const answer = await client.read(file, source, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      line =
        answer.status === "read"
          ? onRead(answer.reading)
          : answer.status === "not_receipt"
            ? RECEIPT_READING.notReceipt
            : receiptUnreadLine(answer.reason);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      if (isReceiptConsentRequired(error)) {
        // Turned off elsewhere since this opened.
        inFlight.current = null;
        setStatus((s) => s && { ...s, optedIn: false });
        show("consent", CONSENT_HEADING_ID);
        return;
      }
      if (isAreaClosed(error)) {
        // Closed since this opened: the button goes, and the line that says so takes the focus.
        inFlight.current = null;
        setMessage(RECEIPT_READING.failed.closed);
        show("closed", ROOT_ID);
        return;
      }
      line = failureLine(error);
    }
    inFlight.current = null;
    setMessage(line);
    setView("ready");
  };

  const press = () => {
    if (inFlight.current) {
      return;
    }
    if (!status?.optedIn) {
      setMessage("");
      show("consent", CONSENT_HEADING_ID);
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    void read(controller);
  };

  const turnOn = async () => {
    if (inFlight.current) {
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setMessage("");
    setView("turning-on");
    try {
      const next = await client.setConsent(true);
      if (controller.signal.aborted) {
        return;
      }
      setStatus(next);
    } catch {
      if (!controller.signal.aborted) {
        inFlight.current = null;
        setMessage(RECEIPT_READING.consent.failed);
        setView("consent");
      }
      return;
    }
    await read(controller);
  };

  // Hidden until the backend says it is open, offline included: nothing shows that cannot be used.
  if (!status?.enabled) {
    return null;
  }
  if (file.type === "application/pdf") {
    return (
      <div className={classes.root} data-testid="receipt-reader">
        <LiveRegion
          announceInitial
          className={classes.line}
          debounceMs={0}
          message={RECEIPT_READING.photosOnly}
        />
      </div>
    );
  }

  const { consent } = RECEIPT_READING;
  const reading = view === "reading";
  const line = reading ? RECEIPT_READING.reading : online ? message : RECEIPT_READING.offline;
  return (
    <div className={classes.root} data-testid="receipt-reader" id={ROOT_ID} tabIndex={-1}>
      {view === "consent" || view === "turning-on" ? (
        <>
          <h3 className={classes.heading} id={CONSENT_HEADING_ID} tabIndex={-1}>
            {consent.heading}
          </h3>
          <dl className={classes.list}>
            <div>
              <dt className={classes.term}>{consent.whatLabel}</dt>
              <dd className={classes.text}>{consent.what}</dd>
            </div>
            <div>
              <dt className={classes.term}>{consent.whoLabel}</dt>
              <dd className={classes.text}>{consent.who}</dd>
            </div>
          </dl>
          <div className={classes.buttons}>
            <Button
              disabled={!online}
              pending={view === "turning-on"}
              size="sm"
              type="button"
              onClick={() => void turnOn()}
            >
              {consent.turnOn}
            </Button>
            <Button
              disabled={view === "turning-on"}
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => {
                setMessage("");
                show("ready", FILL_ID);
              }}
            >
              {consent.notNow}
            </Button>
          </div>
        </>
      ) : view === "closed" ? null : (
        <>
          <p className={classes.line} id="receipt-reader-hint">
            {RECEIPT_READING.hint}
          </p>
          <Button
            aria-describedby="receipt-reader-hint"
            disabled={!online}
            id={FILL_ID}
            pending={reading}
            size="sm"
            type="button"
            variant="secondary"
            onClick={press}
          >
            {RECEIPT_READING.fill}
          </Button>
        </>
      )}
      <LiveRegion announceInitial className={classes.line} debounceMs={0} message={line} />
    </div>
  );
};

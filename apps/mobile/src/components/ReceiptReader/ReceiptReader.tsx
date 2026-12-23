import type {
  ReceiptReading,
  ReceiptReadingSource,
  ReceiptReadingStatusResponse,
} from "@flump/api-contract";
import { RECEIPT_READING, receiptUnreadLine } from "@flump/copy/receiptReading";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { View } from "react-native";
import type { ReadyReceipt } from "../../data/receiptFiles";
import {
  isReceiptConsentRequired,
  isReceiptReadingClosed,
  receiptReadFailure,
} from "../../data/receiptReading";
import type { ReceiptReadingClient } from "../../data/receiptReading";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./ReceiptReader.styles";

export interface ReceiptReaderProps {
  /** The chosen receipt, ready to send (an image already drawn again, with no metadata). */
  file: ReadyReceipt;
  source: ReceiptReadingSource;
  /** The calls it makes: the app's clients, or the gallery's or a test's own. */
  client: ReceiptReadingClient;
  /** No connection: the button stays, disabled, and nothing is sent. */
  offline?: boolean;
  /** The record is being saved: nothing can be asked. */
  disabled?: boolean;
  /** Whether a read is on its way, so the form can wait for it before saving. */
  onReadingChange: (reading: boolean) => void;
  /** Puts what was read into the form, and returns the line that says what was filled in. */
  onRead: (reading: ReceiptReading) => string;
}

type ReaderView = "ready" | "consent" | "turning-on" | "reading" | "closed";

/**
 * "Fill in from receipt" (web's `ReceiptReader`): sends the chosen receipt to be read, on a press
 * only, and hands what was read to the form. A first press asks for consent in place, and nothing
 * is sent before it. Shown once the backend says receipt reading is open to this person. A PDF is
 * not read, and a line says so. Removing
 * or replacing the receipt, or closing the form, unmounts this and drops a read on its way.
 */
export function ReceiptReader({
  file,
  source,
  client,
  offline = false,
  disabled = false,
  onReadingChange,
  onRead,
}: ReceiptReaderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [status, setStatus] = useState<ReceiptReadingStatusResponse | null>(null);
  const [view, setView] = useState<ReaderView>("ready");
  const [message, setMessage] = useState("");
  const [lineFocused, setLineFocused] = useState(false);
  // Aborts whatever is on its way when this goes; also set synchronously on a press, so a second
  // press in the same frame does nothing.
  const inFlight = useRef<AbortController | null>(null);
  const headingRef = useRef<TextRef>(null);
  const lineRef = useRef<TextRef>(null);
  const fillRef = useRef<ComponentRef<typeof View>>(null);
  // Where a screen reader's focus goes once the next view is drawn.
  const focusNext = useRef<"heading" | "fill" | "line" | null>(null);

  const reading = view === "reading";
  const isPdf = file.mimeType === "application/pdf";
  const line = isPdf ? RECEIPT_READING.photosOnly : reading ? RECEIPT_READING.reading : message;
  // Read out on iOS; the line's live region reaches Android only.
  // Not while the focus has just been moved to it, which reads it: it would be heard twice.
  useAnnounceOnIos(status?.enabled && line && !lineFocused ? line : null);

  useEffect(() => {
    if (status || offline) {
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
  }, [client, offline, status]);

  useEffect(
    () => () => {
      inFlight.current?.abort();
    },
    [],
  );

  const sending = reading || view === "turning-on";
  useEffect(() => {
    if (!sending) {
      return;
    }
    onReadingChange(true);
    return () => onReadingChange(false);
  }, [sending, onReadingChange]);

  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next) {
      const refs = { heading: headingRef, fill: fillRef, line: lineRef };
      focusScreenReader(refs[next].current);
    }
  }, [view]);

  const askConsent = () => {
    focusNext.current = "heading";
    setLineFocused(false);
    setView("consent");
  };

  /** `lineHasFocus`: consent was just turned on, so the focus is on the line already. */
  const read = async (controller: AbortController, lineHasFocus = false) => {
    setMessage("");
    setView("reading");
    let result: string;
    try {
      const answer = await client.read(file, source, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      result =
        answer.status === "read"
          ? onRead(answer.reading)
          : answer.status === "not_receipt"
            ? RECEIPT_READING.notReceipt
            : receiptUnreadLine(answer.reason);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      inFlight.current = null;
      if (isReceiptConsentRequired(error)) {
        // Turned off elsewhere since this opened.
        setStatus((s) => s && { ...s, optedIn: false });
        askConsent();
        return;
      }
      if (isReceiptReadingClosed(error)) {
        // Closed since this opened: the button goes, and the line that says so takes the focus. If
        // it has it already, moving there says nothing, so the line reads itself out.
        setMessage(RECEIPT_READING.failed.closed);
        focusNext.current = lineHasFocus ? null : "line";
        setLineFocused(!lineHasFocus);
        setView("closed");
        return;
      }
      result = receiptReadFailure(error);
    }
    inFlight.current = null;
    setLineFocused(false);
    setMessage(result);
    setView("ready");
  };

  const press = () => {
    if (inFlight.current || offline || disabled) {
      return;
    }
    if (!status?.optedIn) {
      setMessage("");
      askConsent();
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    void read(controller);
  };

  const turnOn = async () => {
    if (inFlight.current || offline || disabled) {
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
    // The button is busy while it reads, so the line that says so takes the focus.
    focusNext.current = "line";
    setLineFocused(true);
    await read(controller, true);
  };

  if (isPdf) {
    // There, empty, before the backend answers, so TalkBack hears its text change.
    return (
      <View style={styles.base} testID="receipt-reader">
        <Text
          textStyle="body.sm"
          color="secondary"
          accessibilityLiveRegion="polite"
          testID="receipt-reader-line"
        >
          {status?.enabled ? line : ""}
        </Text>
      </View>
    );
  }

  // Hidden until the backend says it is open: nothing shows that cannot be used.
  if (!status?.enabled) {
    return null;
  }
  const { consent } = RECEIPT_READING;
  return (
    <View style={styles.base} testID="receipt-reader">
      {view === "consent" || view === "turning-on" ? (
        <>
          <Text
            accessibilityRole="header"
            textStyle="label.md"
            ref={headingRef}
            testID="receipt-reader-heading"
          >
            {consent.heading}
          </Text>
          <View style={styles.fact}>
            <Text textStyle="label.sm">{consent.whatLabel}</Text>
            <Text textStyle="body.sm" color="secondary">
              {consent.what}
            </Text>
          </View>
          <View style={styles.fact}>
            <Text textStyle="label.sm">{consent.whoLabel}</Text>
            <Text textStyle="body.sm" color="secondary">
              {consent.who}
            </Text>
          </View>
          <View style={styles.buttons}>
            <Button
              label={consent.turnOn}
              size="sm"
              disabled={offline || disabled}
              pending={view === "turning-on"}
              testID="receipt-reader-turn-on"
              onPress={() => void turnOn()}
            />
            <Button
              label={consent.notNow}
              size="sm"
              variant="ghost"
              disabled={view === "turning-on"}
              testID="receipt-reader-not-now"
              onPress={() => {
                setMessage("");
                focusNext.current = "fill";
                setView("ready");
              }}
            />
          </View>
        </>
      ) : view === "closed" ? null : (
        <>
          <Text textStyle="body.sm" color="secondary">
            {RECEIPT_READING.hint}
          </Text>
          <Button
            label={RECEIPT_READING.fill}
            variant="secondary"
            style={styles.fill}
            disabled={offline || disabled}
            pending={reading}
            ref={fillRef}
            testID="receipt-reader-fill"
            onPress={press}
          />
        </>
      )}
      {/* Always present, so TalkBack hears its text change. */}
      <Text
        textStyle="body.sm"
        color="secondary"
        accessibilityLiveRegion={lineFocused ? "none" : "polite"}
        ref={lineRef}
        testID="receipt-reader-line"
      >
        {offline && !reading ? RECEIPT_READING.offline : line}
      </Text>
    </View>
  );
}

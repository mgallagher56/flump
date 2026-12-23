import { HumanCheckMessage } from "@flump/api-contract";
import { SIGN_IN_CODE } from "@flump/copy/signIn";
import { useEffect, useEffectEvent, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { WebView } from "react-native-webview";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { styles } from "./HumanCheck.styles";

const CLOUDFLARE = "https://challenges.cloudflare.com";

/** The page gives up by itself after 15 seconds, so this is only for a page that never loads. */
export const PAGE_WITHIN_MS = 20_000;

export interface HumanCheckProps {
  /** Flump's own page that shows the check (`SignInCodes.checkUrl`). */
  url: string;
  /** Null once there will be no answer: the server then says what to do. */
  onAnswer: (answer: string | null) => void;
  /** The last answer is too old to use, and the page is getting another. */
  onAsking?: () => void;
}

function readMessage(data: string): HumanCheckMessage | null {
  try {
    return HumanCheckMessage.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}

/**
 * Cloudflare's human check, on Flump's own web page in a small web view, which is how Cloudflare
 * supports phone apps. Out of sight unless Cloudflare needs the person. It can open that page and
 * Cloudflare's frame and nothing else, keeps nothing afterwards, and only a message from Flump's
 * page is listened to. The answer is not trusted here: Flump's server asks Cloudflare about it.
 */
export function HumanCheck({ url, onAnswer, onAsking }: HumanCheckProps) {
  const [isShown, setIsShown] = useState(false);
  const [isHeard, setIsHeard] = useState(false);
  const giveUp = useEffectEvent(() => onAnswer(null));
  useEffect(() => {
    const timer = isHeard ? undefined : setTimeout(giveUp, PAGE_WITHIN_MS);
    return () => clearTimeout(timer);
  }, [isHeard]);
  const { origin } = new URL(url);
  const isAllowed = (address: string) =>
    address === "about:blank" ||
    address === "about:srcdoc" ||
    (URL.canParse(address) && [origin, CLOUDFLARE].includes(new URL(address).origin));
  function hear(message: HumanCheckMessage) {
    setIsHeard(true);
    switch (message.state) {
      case "answered":
        return onAnswer(message.token);
      case "failed":
        return onAnswer(null);
      case "asking":
        return onAsking?.();
      case "interactive":
        AccessibilityInfo.announceForAccessibility(SIGN_IN_CODE.checkNeeded);
        return setIsShown(true);
    }
  }
  const page = (
    <View
      accessibilityElementsHidden={!isShown}
      importantForAccessibility={isShown ? "auto" : "no-hide-descendants"}
      pointerEvents={isShown ? "auto" : "none"}
      style={isShown ? styles.shown : styles.unseen}
      testID="human-check"
    >
      <WebView
        incognito
        onError={() => onAnswer(null)}
        onHttpError={({ nativeEvent }) => {
          if (nativeEvent.url === url) {
            onAnswer(null);
          }
        }}
        onMessage={({ nativeEvent }) => {
          if (URL.canParse(nativeEvent.url) && new URL(nativeEvent.url).origin === origin) {
            const message = readMessage(nativeEvent.data);
            if (message) {
              hear(message);
            }
          }
        }}
        onShouldStartLoadWithRequest={(request) => isAllowed(request.url)}
        originWhitelist={[origin, CLOUDFLARE, "about:*"]}
        setSupportMultipleWindows={false}
        source={{ uri: url }}
        style={styles.page}
        testID="human-check-page"
      />
    </View>
  );
  return (
    <>
      {isShown ? <InlineAlert message={SIGN_IN_CODE.checkNeeded} tone="info" /> : null}
      {page}
    </>
  );
}

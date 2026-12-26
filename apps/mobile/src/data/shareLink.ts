/**
 * Hands a link to the phone's own share sheet (Messages, WhatsApp, mail, copy). Flump sends
 * nothing itself, and never learns where the link went.
 */
import { Platform } from "react-native";
import { shareWords } from "../device/shareSheet";

interface LinkToShare {
  title: string;
  /** The words that go before the link in a message. */
  text: string;
  url: string;
}

export type ShareLink = (link: LinkToShare) => Promise<void>;

export const shareLink: ShareLink = async ({ title, text, url }) => {
  try {
    // Android's sheet takes words alone and drops `url`, so there the link goes in the message.
    await shareWords(
      Platform.OS === "ios" ? { message: text, url } : { title, message: `${text}\n${url}` },
    );
  } catch {
    // Nothing on the phone could take it. The link stays on the page to copy.
  }
};

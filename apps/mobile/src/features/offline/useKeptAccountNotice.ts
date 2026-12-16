/**
 * Says once that a change to an account was kept on this phone to send later (offline, or Flump
 * could not be reached), by what happened to the save and never by the connection. The notice is
 * held by the outbox's provider (`KeptNotices`) and taken by the first page in front that shows
 * it: the account's own page after a quick update, or the page the edit form goes back to
 * (Mortgage, Cards and loans, Savings, Pension, Accounts, Home). Taken, it is not shown again.
 */
import { useEffect, useState } from "react";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useOutboxContext } from "../../data/OutboxProvider";
import { useScreenFocused } from "../../navigation/screenFocus";

/** What a page shows: the words, and a count that keys its Toast so each notice is said again. */
export interface KeptNotice {
  message: string;
  count: number;
}

/**
 * The kept notice for a change to `account` (one account's page), or to any account (a page the
 * edit form goes back to). Null until there is one; taken only while the page is in front.
 */
export function useKeptAccountNotice(account?: string): KeptNotice | null {
  const notices = useOutboxContext()?.keptNotices;
  const focused = useScreenFocused();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!notices || !focused) {
      return;
    }
    const look = () => {
      if (notices.take((id) => account === undefined || id === account)) {
        setCount((n) => n + 1);
      }
    };
    look();
    return notices.subscribe(look);
  }, [notices, focused, account]);
  return count > 0 ? { message: OFFLINE_EDITS.kept, count } : null;
}

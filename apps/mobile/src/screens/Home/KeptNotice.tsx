import { Toast } from "../../components/Toast/Toast";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";

/**
 * Says once that a change to an account was kept on this phone, when the form goes back here (an
 * estimate's mortgage link from Home, or an edit opened by a link). Its own component, so the
 * notice is taken only where the Toast shows, never under the terms or not-set-up screens.
 */
export function KeptNotice({ testID }: { testID: string }) {
  const kept = useKeptAccountNotice();
  return kept ? <Toast key={kept.count} message={kept.message} testID={testID} /> : null;
}

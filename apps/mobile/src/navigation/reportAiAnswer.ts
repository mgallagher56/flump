import { router } from "expo-router";
import { closeOpenSheets } from "../components/SheetModal/openSheets";

/**
 * "Report this answer" under an AI answer: Send feedback, marked as from there. The answer sits in
 * the page help, a sheet above every page, so the sheet closes first.
 */
export async function reportAiAnswer(): Promise<void> {
  if (await closeOpenSheets()) {
    router.push({ pathname: "/feedback", params: { from: "ask" } });
  }
}

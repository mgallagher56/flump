/**
 * Warns when a screen in the website's phone (AppPhone, AppPhoneTour) has changed since its picture
 * was taken. It never fails for that: new pictures need an emulator, and a change to the code may
 * not show. It fails only when a file it watches is gone, so the warning cannot go quiet.
 *   bun scripts/check-phone-pictures.ts
 */
import { phonePictureFingerprints, RETAKE_GUIDE, stalePhonePictures } from "./lib/phone-pictures";
import type { Fingerprints } from "./lib/phone-pictures";
import { repoRoot } from "./lib/scan";
import record from "./phone-pictures.json";

const taken: Partial<Fingerprints> = record;
const stale = stalePhonePictures(taken, phonePictureFingerprints(repoRoot));

if (stale.length === 0) {
  console.log("check-phone-pictures: OK");
} else {
  const message = `The website's phone pictures may be out of date: ${stale.join(", ")}. The app's screens have changed since they were taken. To retake them, see ${RETAKE_GUIDE}`;
  console.log(
    process.env.GITHUB_ACTIONS
      ? `::warning title=Website phone pictures::${message}`
      : `WARNING (advisory, not failing): ${message}`,
  );
}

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

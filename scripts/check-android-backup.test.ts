import { describe, expect, test } from "bun:test";
import { checkBackup } from "./check-android-backup";

const manifest = (attrs: string) =>
  `<manifest><application android:name=".MainApplication" ${attrs}><activity/></application></manifest>`;
const both =
  'android:allowBackup="false" android:fullBackupContent="@xml/backup" android:dataExtractionRules="@xml/extract"';
const widget = `<exclude domain="sharedpref" path="expo.modules.widgets.xml"/>`;
const fullRules = `<full-backup-content><include domain="sharedpref" path="."/><exclude domain="sharedpref" path="SecureStore"/>${widget}</full-backup-content>`;
const extractRules = (transferExcludes = true) =>
  `<data-extraction-rules><cloud-backup><include domain="sharedpref" path="."/><exclude domain="sharedpref" path="SecureStore"/>${widget}</cloud-backup><device-transfer><include domain="sharedpref" path="."/>${transferExcludes ? '<exclude domain="sharedpref" path="SecureStore"/>' : ""}${widget}</device-transfer></data-extraction-rules>`;
const rules =
  (extract = extractRules()) =>
  (name: string) =>
    ({ backup: fullRules, extract })[name];

describe("check-android-backup", () => {
  test("passes when backup is off and both rule files exclude the secure store everywhere", () => {
    expect(checkBackup(manifest(both), rules())).toEqual([]);
  });

  test("fails when backup is on, or left at Android's default, which is on", () => {
    const off = 'android:allowBackup="false"';
    for (const attrs of [both.replace(off, 'android:allowBackup="true"'), both.replace(off, "")]) {
      expect(checkBackup(manifest(attrs), rules()).map((f) => f.problem)).toEqual([
        "the manifest does not turn backup off (android:allowBackup)",
      ]);
    }
  });

  test("fails when the manifest names no rules, even with backup off", () => {
    expect(
      checkBackup(manifest('android:allowBackup="false"'), rules()).map((f) => f.problem),
    ).toEqual([
      "the manifest has no android:fullBackupContent, so a copy holds everything",
      "the manifest has no android:dataExtractionRules, so a copy holds everything",
    ]);
  });

  test("fails when device transfer would carry the secure store", () => {
    expect(checkBackup(manifest(both), rules(extractRules(false))).map((f) => f.problem)).toEqual([
      "extract.xml: <device-transfer> does not exclude the SecureStore shared preferences",
    ]);
  });

  test("fails when a section would carry what the home screen widget shows", () => {
    const noWidget = extractRules().replace(widget, "");
    expect(checkBackup(manifest(both), rules(noWidget)).map((f) => f.problem)).toEqual([
      "extract.xml: <cloud-backup> does not exclude the expo.modules.widgets shared preferences",
    ]);
  });

  test("fails when a section is missing or a file cannot be found", () => {
    const noTransfer = extractRules().replace(/<device-transfer>[\s\S]*<\/device-transfer>/, "");
    expect(checkBackup(manifest(both), rules(noTransfer)).map((f) => f.problem)).toEqual([
      "extract.xml: <device-transfer> is missing, so its default backs up everything",
    ]);
    expect(checkBackup(manifest(both), () => undefined).map((f) => f.problem)).toEqual([
      "backup.xml was not found",
      "extract.xml was not found",
    ]);
  });
});

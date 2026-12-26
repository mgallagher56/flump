import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HELP_ARTICLES } from "../packages/copy/src/help/articles";
import { sharedFilesUsedBy, wordsInFiles } from "./lib/app-words";
import type { SourceFile } from "./lib/app-words";
import { loadFunctionalityMap } from "./lib/functionality-map-fs";
import {
  labelProblems,
  linkProblems,
  mapParts,
  parseLeftOut,
  pictureProblems,
  staleLeftOut,
} from "./lib/help-articles";
import { failuresSinceMain, HELP_DIR, LEFT_OUT_PATH } from "./lib/help-history";
import { collectFiles, MOBILE_SCAN_DIRS, readSource, repoRoot } from "./lib/scan";

const pages = loadFunctionalityMap(repoRoot).pages.map((entry) => entry.page);
const leftOut = parseLeftOut(readFileSync(join(repoRoot, LEFT_OUT_PATH), "utf8"));

const SAMPLE_FILE =
  /(?:\.states|\.?fixtures|TestData|\/sample[A-Z]\w*|Sample|\/testing)\.tsx?$|\/test\//;

const filesIn = (dirs: Array<string>): Array<SourceFile> =>
  collectFiles(repoRoot, dirs).flatMap((path) =>
    path.startsWith(`${HELP_DIR}/`) || SAMPLE_FILE.test(path)
      ? []
      : [{ path, source: readSource(repoRoot, path) }],
  );
const FORM_WORDS = /^packages\/finance-engine\/src\/(?:[\w-]+-(?:entry|form)|invoicing\/page)\.ts$/;
const shared = [
  ...filesIn(["packages/copy/src"]),
  ...filesIn(["packages/finance-engine/src"]).filter(({ path }) => FORM_WORDS.test(path)),
];
const phone = filesIn(MOBILE_SCAN_DIRS);
const web = filesIn(["apps/web/app", "packages/ui/src"]);
const locale = readSource(repoRoot, "apps/web/public/locales/en/common.json");
const words = {
  phone: wordsInFiles([...phone, ...sharedFilesUsedBy(phone, shared)]),
  web: wordsInFiles([
    ...web,
    ...sharedFilesUsedBy(web, shared),
    { path: "common.ts", source: `export default ${locale}` },
  ]),
};

const pictureFiles = readdirSync(join(repoRoot, "apps/marketing/public/help-pictures")).filter(
  (file) => !file.startsWith("."),
);

const failures = [
  ...[
    ...linkProblems(HELP_ARTICLES, pages),
    ...labelProblems(HELP_ARTICLES, words),
    ...pictureProblems(HELP_ARTICLES, pictureFiles),
  ].map(({ article, message }) => `${article}: ${message}`),
  ...staleLeftOut(leftOut, HELP_ARTICLES, mapParts(pages)).map(
    (part) => `${LEFT_OUT_PATH}: ${part} is gone or has an article now, so remove its line`,
  ),
];

const sinceMain = await failuresSinceMain({
  root: repoRoot,
  pages,
  articles: HELP_ARTICLES,
  leftOut,
});
if (sinceMain !== "no merge base") {
  failures.push(...sinceMain);
} else if (process.env.CI) {
  console.error("check-help-articles: no merge base with origin/main here (a shallow clone?)");
  process.exit(2);
} else {
  console.log("check-help-articles: not compared with main, which is not here");
}

for (const failure of failures) {
  console.error(`FAIL ${failure}`);
}
if (failures.length > 0) {
  process.exit(1);
}
console.log(`Help articles ok: ${HELP_ARTICLES.length} articles`);

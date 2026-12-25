import { setUpPaper } from "../../illustrations/setUpPapers";
import type { SetUpPaperName } from "../../illustrations/setUpPapers";
import { DocumentDrawing } from "../DocumentPicture/DocumentPicture";

export interface SetUpPaperProps {
  paper: SetUpPaperName;
  width: number;
  testID?: string;
}

export function SetUpPaper({ paper, width, testID }: SetUpPaperProps) {
  return <DocumentDrawing picture={setUpPaper(paper)} width={width} testID={testID} />;
}

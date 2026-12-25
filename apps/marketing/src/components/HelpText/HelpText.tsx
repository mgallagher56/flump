import { helpTextParts } from "@flump/copy/help/article";
import type { FC } from "react";
import { strongWords } from "./HelpText.styles";

export interface HelpTextProps {
  text: string;
}

export const HelpText: FC<HelpTextProps> = ({ text }) =>
  helpTextParts(text).map((part, index) =>
    part.strong ? (
      <strong className={strongWords} key={`${index}-${part.text}`}>
        {part.text}
      </strong>
    ) : (
      part.text
    ),
  );

import type { FC } from "react";
import { twoLines } from "./TwoLines.styles";

export const TwoLines: FC<{ title?: string; line?: string }> = ({ title, line }) => {
  const classes = twoLines();
  return (
    <span className={classes.root}>
      {title ? <strong className={classes.title}>{title}</strong> : null}
      {line ? <span className={classes.line}>{line}</span> : null}
    </span>
  );
};

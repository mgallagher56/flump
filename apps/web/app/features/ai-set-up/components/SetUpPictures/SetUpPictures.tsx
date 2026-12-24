import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { formatCurrency } from "@flump/format";
import { Icon, OrbImage } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { ArrowDown, ArrowRight } from "lucide-react";
import type { FC } from "react";
import { filePath, fileSheet, note } from "./SetUpPictures.styles";

const SHEET_ROWS = [
  ["Current account", "1,380", "1,420"],
  ["Easy access", "6,000", "6,250"],
  ["Cash ISA", "2,900", "3,000"],
  ["Credit card", "1,210", "1,140"],
  ["Rent", "850", "850"],
];

export interface FileSheetProps {
  isSmall?: boolean;
}

export const FileSheet: FC<FileSheetProps> = ({ isSmall = false }) => {
  const classes = fileSheet();
  return (
    <span aria-hidden="true" className={classes.root}>
      {[["", "Nov", "Dec"], ...SHEET_ROWS.slice(0, isSmall ? 3 : 5)].map(([name, before, now]) => (
        <span className={name ? classes.row : cx(classes.row, classes.head)} key={name}>
          <span className={classes.name}>{name}</span>
          {isSmall ? null : <span className={classes.cell}>{before}</span>}
          <span className={classes.cell}>{now}</span>
        </span>
      ))}
    </span>
  );
};

const ANSWERS = [
  ["Monthly rent", 850],
  ["Cash and savings", 5000],
] as const;

export const AnswersNote: FC = () => {
  const classes = note();
  return (
    <span aria-hidden="true" className={classes.root}>
      {ANSWERS.map(([question, answer]) => (
        <span className={classes.answer} key={question}>
          {question}
          <strong className={classes.box}>{formatCurrency(answer)}</strong>
        </span>
      ))}
    </span>
  );
};

const TO_CHECK = [
  ["Accounts", "5"],
  ["Balances", "120"],
  ["Budget", "14"],
];

export const FilePath: FC<{ app: string }> = ({ app }) => {
  const classes = filePath();
  const paper = note();
  const { file, app: reads, flump } = AI_SET_UP.before;
  const arrow = (
    <li aria-hidden="true" className={classes.arrow}>
      <span className={classes.down}>
        <Icon icon={ArrowDown} size="md" />
      </span>
      <span className={classes.across}>
        <Icon icon={ArrowRight} size="md" />
      </span>
    </li>
  );
  return (
    <ol className={classes.root} data-testid="ai-set-up-path" id="ai-set-up-path">
      <li className={classes.stop}>
        <span className={classes.picture}>
          <FileSheet isSmall />
        </span>
        <strong className={classes.label}>{file.label}</strong>
        <span>{file.line}</span>
      </li>
      {arrow}
      <li className={classes.stop}>
        <span className={classes.picture}>
          <OrbImage emphasis="still" size={92} tone="violet" />
        </span>
        <strong className={classes.label}>{`${app.charAt(0).toUpperCase()}${app.slice(1)}`}</strong>
        <span>{reads.line}</span>
      </li>
      {arrow}
      <li className={classes.stop}>
        <span className={classes.picture}>
          <span aria-hidden="true" className={paper.root}>
            <strong>To check</strong>
            {TO_CHECK.map(([kind, count]) => (
              <span className={paper.line} key={kind}>
                {kind} <strong>{count}</strong>
              </span>
            ))}
          </span>
        </span>
        <strong className={classes.label}>{flump.label}</strong>
        <span>{flump.line}</span>
      </li>
    </ol>
  );
};

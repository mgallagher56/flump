import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { inset } from "./ExampleInset.styles";

export interface ExampleInsetProps {
  className?: string;
  children: ReactNode;
}

/** The sunken panel inside an example card (or on a band) that sets a picture apart from its words. */
export const ExampleInset: FC<ExampleInsetProps> = ({ className, children }) => (
  <div className={cx(inset, className)}>{children}</div>
);

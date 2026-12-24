import type { FC } from "react";
import { lateChunk, LatePart } from "../../utils/latePart";
import type { TryItSectionProps } from "./TryItSection";

const chunk = lateChunk("try-it", () => import("./TryItSection").then((m) => m.TryItSection));

/** The kept calculators: only two of the five area pages show one, so none loads them at first. */
export const LateTryItSection: FC<TryItSectionProps> = (props) => (
  <LatePart key={props.area} chunk={chunk} props={props} />
);

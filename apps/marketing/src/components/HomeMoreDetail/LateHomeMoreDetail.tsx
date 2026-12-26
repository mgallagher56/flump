import type { FC } from "react";
import { lateChunk, LatePart } from "../../utils/latePart";

const chunk = lateChunk("more-detail", () =>
  import("./HomeMoreDetail").then((m) => m.HomeMoreDetail),
);

export const LateHomeMoreDetail: FC = () => <LatePart chunk={chunk} props={{}} />;

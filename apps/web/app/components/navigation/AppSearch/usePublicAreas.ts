import type { FeatureKey } from "@flump/api-contract";
import { useEffect, useState } from "react";
import { PUBLIC_AREAS_PATH } from "~/features/example/examplePaths";

const NONE: ReadonlyArray<FeatureKey> = [];

const isAreasAnswer = (answer: unknown): answer is { areas: ReadonlyArray<FeatureKey> } =>
  typeof answer === "object" && answer !== null && "areas" in answer && Array.isArray(answer.areas);

const loadAreas = async (signal: AbortSignal): Promise<ReadonlyArray<FeatureKey>> => {
  const response = await fetch(PUBLIC_AREAS_PATH, { signal });
  const answer: unknown = response.ok ? await response.json() : null;
  return isAreasAnswer(answer) ? answer.areas : NONE;
};

export function usePublicAreas(): ReadonlyArray<FeatureKey> {
  const [areas, setAreas] = useState(NONE);
  useEffect(() => {
    const controller = new AbortController();
    loadAreas(controller.signal).then(setAreas, () => {});
    return () => controller.abort();
  }, []);
  return areas;
}

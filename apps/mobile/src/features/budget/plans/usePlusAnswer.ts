import { useState } from "react";
import { useEntitlements } from "../../../data/entitlements";
import { useFeaturesRead } from "../../../data/features";

export function usePlusAnswer(enabled: boolean): "waiting" | "needed" | "open" {
  const { features, waiting } = useFeaturesRead({ enabled });
  const plusOn = features?.includes("plus") === true;
  const { data, isLoading, failureCount } = useEntitlements({ enabled: enabled && plusOn });
  const [answered, setAnswered] = useState<"needed" | "open" | null>(null);
  if (waiting || (isLoading && failureCount === 0)) {
    return answered ?? "waiting";
  }
  const answer = plusOn && data?.plus === false ? "needed" : "open";
  if (answer !== answered) {
    setAnswered(answer);
  }
  return answer;
}

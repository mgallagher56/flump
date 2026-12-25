import { GOALS_IN_ORDER_SECTION } from "@flump/copy/goalsInOrderSection";
import { Button } from "../Button/Button";

export interface GoalsInOrderLinkProps {
  onPress: () => void;
}

export function GoalsInOrderLink({ onPress }: GoalsInOrderLinkProps) {
  return (
    <Button
      label={GOALS_IN_ORDER_SECTION.link}
      variant="link"
      size="sm"
      accessibilityRole="link"
      testID="goals-in-order-link"
      onPress={onPress}
    />
  );
}

import { guestJoinLine, SPLIT_GUEST as COPY } from "@flump/copy/splitCosts";
import { useMemo } from "react";
import { View } from "react-native";
import { USE_CALCULATORS } from "../../copy/auth";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./SharedGroupOffer.styles";

export type SharedGroupOfferProps =
  | {
      /** Signed in, with a name chosen: a place in the group. */
      kind: "join";
      name: string;
      pending: boolean;
      /** Why joining was refused. */
      error: string | null;
      onJoin: () => void;
    }
  | {
      /** Signed out: an account. */
      kind: "account";
      /** Group expenses is open to everyone, so a new account would have it. */
      groups: boolean;
      /** The sign-in page is open, or its answer is being checked. */
      pending: boolean;
      /** Why the last sign-in did not finish. */
      error: string | null;
      onCreateAccount: () => void;
      onSignIn: () => void;
      onOpenCalculators: () => void;
    };

/** On a shared group: a quiet way from looking to adding costs, and what else Flump does. */
export function SharedGroupOffer(props: SharedGroupOfferProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const problem = props.error ? (
    <InlineAlert message={props.error} testID="shared-group-offer-error" />
  ) : null;
  if (props.kind === "join") {
    return (
      <Card testID="shared-group-offer">
        <View style={styles.content}>
          <Text accessibilityRole="header" textStyle="heading.md">
            {COPY.joinTitle}
          </Text>
          <Text color="onCardSecondary">{guestJoinLine(props.name)}</Text>
          {problem}
          <Button
            label={COPY.joinButton}
            pending={props.pending}
            testID="shared-group-join"
            onPress={props.onJoin}
          />
        </View>
      </Card>
    );
  }
  const { groups, pending } = props;
  const benefits = groups
    ? [COPY.accountGroupBenefit, ...COPY.accountBenefits]
    : COPY.accountBenefits;
  return (
    <Card testID="shared-group-offer">
      <View style={styles.content}>
        <Text accessibilityRole="header" textStyle="heading.md">
          {groups ? COPY.joinTitle : COPY.otherTitle}
        </Text>
        <Text color="onCardSecondary">{groups ? COPY.accountLine : COPY.otherLine}</Text>
        <View
          accessibilityRole="list"
          accessibilityLabel={COPY.benefitsLabel}
          style={styles.benefits}
        >
          {benefits.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <Icon name="circle-check" size="sm" color="primary" />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>
        {problem}
        <Button
          label={COPY.accountButton}
          variant="outline"
          pending={pending}
          testID="shared-group-create-account"
          onPress={props.onCreateAccount}
        />
        <Button
          label={COPY.signInButton}
          variant="ghost"
          disabled={pending}
          testID="shared-group-sign-in"
          onPress={props.onSignIn}
        />
        <Button
          label={USE_CALCULATORS}
          variant="ghost"
          disabled={pending}
          testID="shared-group-calculators"
          onPress={props.onOpenCalculators}
        />
      </View>
    </Card>
  );
}

import { HOUSEHOLD_CHECK_IN } from "@flump/copy/householdCheckIn";
import type { HouseholdCheckInOffer } from "@flump/finance-engine/check-in";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { exactMoney, typeLabel } from "../../copy/checkIn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./HouseholdMatch.styles";

export interface HouseholdMatchProps {
  accountName: string;
  /** Null once nothing is left to match: then only a failed save has anything to say. */
  offer: HouseholdCheckInOffer | null;
  /** Puts the shared balance in the card's field. It is saved only when the person saves it. */
  onUse: (balance: number) => void;
  onMatch: (ref: string | null) => void;
  saving?: boolean;
  /** The server refused the match, or gave no answer. */
  failure?: "failed" | "unconfirmed" | null;
}

/** The option for "Not matched": never a reference. */
const NONE = "none";

/**
 * A joint account's part of the shared check-in (E34 C5), as web's `HouseholdMatch`: the balance
 * the other person's record of the same account holds this month, to use or ignore, and the
 * person's own match to that account. With no balance there is no offer, and nothing says so (G4).
 */
export function HouseholdMatch({
  accountName,
  offer,
  onUse,
  onMatch,
  saving = false,
  failure = null,
}: HouseholdMatchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [choosing, setChoosing] = useState(false);
  if (!offer) {
    return failure ? (
      <InlineAlert message={HOUSEHOLD_CHECK_IN.nothingToMatch} testID="check-in-match-error" />
    ) : null;
  }
  const { choices, matched, balance } = offer;
  const open = matched ? HOUSEHOLD_CHECK_IN.changeMatch : HOUSEHOLD_CHECK_IN.match;

  return (
    <View style={styles.root} testID="check-in-household">
      {balance !== null ? (
        <Button
          label={HOUSEHOLD_CHECK_IN.takeBalance(exactMoney(balance))}
          accessibilityLabel={`${HOUSEHOLD_CHECK_IN.takeBalance(exactMoney(balance))}, ${accountName}`}
          variant="secondary"
          testID="check-in-use-shared"
          onPress={() => onUse(balance)}
        />
      ) : null}
      {matched && !choosing ? (
        <Text color="secondary" testID="check-in-matched">
          {HOUSEHOLD_CHECK_IN.matchedTo(matched.name)}
        </Text>
      ) : null}
      {choosing ? (
        <FormField label={HOUSEHOLD_CHECK_IN.label} hint={HOUSEHOLD_CHECK_IN.hint}>
          <SelectField
            label={HOUSEHOLD_CHECK_IN.label}
            onChange={(ref) => {
              setChoosing(false);
              onMatch(ref === NONE ? null : ref);
            }}
            options={[
              { value: NONE, label: HOUSEHOLD_CHECK_IN.none },
              ...choices.map((c) => {
                const type = typeLabel(c.type, c.name);
                return { value: c.ref, label: type ? `${c.name}, ${type.toLowerCase()}` : c.name };
              }),
            ]}
            testID="check-in-match"
            value={matched?.ref ?? NONE}
          />
        </FormField>
      ) : (
        <Button
          label={open}
          accessibilityLabel={`${open}, ${accountName}`}
          variant="ghost"
          flush="wide"
          pending={saving}
          testID="check-in-match-open"
          onPress={() => setChoosing(true)}
        />
      )}
      {failure ? (
        <InlineAlert message={HOUSEHOLD_CHECK_IN[failure]} testID="check-in-match-error" />
      ) : null}
    </View>
  );
}

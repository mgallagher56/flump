/**
 * Web's `TaxPotCard` (Self Assessment, UK). The engine works everything out and
 * `@flump/copy/taxPot` words it; the ruling is in docs/audit/plans/decisions/2026-12-22-tax-pot.md. The
 * account is saved on Save only.
 */
import { SAVE } from "@flump/copy/settings";
import {
  TAX_POT,
  taxPotAbout,
  taxPotBillLabel,
  taxPotBillNote,
  taxPotCaption,
  taxPotHeadings,
  taxPotNotes,
  taxPotOptions,
  taxPotPaymentLabel,
  taxPotPaymentLines,
} from "@flump/copy/taxPot";
import type { TaxPot } from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatWholePounds, Money, spokenPounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles } from "./TaxPotCard.styles";

export interface TaxPotCardProps {
  /** The engine's figures (`selectTaxPot`), worked out for the saved account. */
  pot: TaxPot;
  currentTaxYear: string;
  /** "Not sent yet" while a change to the account waits on this phone. */
  notSent?: string | null;
  /** Saves the account, or null for none. "kept" is kept on this phone to send later. */
  onSave: (accountId: string | null) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** Saves whether payments on account are included, with the same answers. */
  onSaveCovers: (paymentsOnAccount: boolean) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** Defaults to "tax-pot". */
  testID?: string;
}

export function TaxPotCard({
  pot,
  currentTaxYear,
  notSent = null,
  onSave,
  onSaveCovers,
  testID = "tax-pot",
}: TaxPotCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const saved = pot.account?.id ?? "";
  const [picked, setPicked] = useState(saved);
  // The saved account moved (saved here, or on another device): follow it, unless a choice is
  // still waiting to be saved, which stays with its Save button.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (picked === lastSaved) {
      setPicked(saved);
    }
  }
  // An account that stops being one to choose while it waits to be saved is no choice any more.
  const canSave = picked === "" || pot.choices.some((choice) => choice.id === picked);
  const chosen = canSave ? picked : saved;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    setToast(null);
    const result = await onSave(chosen === "" ? null : chosen);
    setSaving(false);
    if (result === "conflict" || result === "failed") {
      setError(result === "conflict" ? SAVE.conflict : TAX_POT.saveFailed);
      return;
    }
    const done = chosen === "" ? TAX_POT.removed : TAX_POT.saved;
    setToast((t) => ({
      message: result === "kept" ? OFFLINE_EDITS.kept : done,
      count: (t?.count ?? 0) + 1,
    }));
  };

  const [savingCovers, setSavingCovers] = useState(false);
  const [coversError, setCoversError] = useState<string | null>(null);
  const saveCovers = async (paymentsOnAccount: boolean) => {
    setSavingCovers(true);
    setCoversError(null);
    setToast(null);
    const result = await onSaveCovers(paymentsOnAccount);
    setSavingCovers(false);
    if (result === "conflict" || result === "failed") {
      setCoversError(result === "conflict" ? SAVE.conflict : TAX_POT.coversFailed);
      return;
    }
    setToast((t) => ({
      message: result === "kept" ? OFFLINE_EDITS.kept : TAX_POT.coversSaved,
      count: (t?.count ?? 0) + 1,
    }));
  };

  const headings = taxPotHeadings(pot);
  const rows = pot.payments
    ? pot.payments.list.map((payment) => ({
        id: payment.dueDate,
        label: taxPotPaymentLabel(payment),
        figure: formatWholePounds(payment.amount),
        note: taxPotPaymentLines(payment, pot.account).join("\n"),
      }))
    : pot.bills.map((bill) => ({
        id: bill.taxYear,
        label: taxPotBillLabel(bill),
        figure: formatWholePounds(bill.bill),
        note: taxPotBillNote(bill, pot.account),
      }));
  const caption = taxPotCaption(pot);
  const notes = taxPotNotes(pot);
  const about = taxPotAbout(pot, currentTaxYear);
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={TAX_POT.title}
        description={headings.intro}
        testID={`${testID}-header`}
      />
      <Card padding="lg">
        <View style={styles.body}>
          {pot.monthly === null ? null : (
            <View
              accessible
              accessibilityLabel={[
                headings.monthly,
                TAX_POT.estimate,
                spokenPounds(pot.monthly),
                caption,
              ]
                .filter(Boolean)
                .join(", ")}
              style={styles.group}
              testID={`${testID}-monthly`}
            >
              <View style={styles.label}>
                <Text textStyle="label.md" color="secondary">
                  {headings.monthly}
                </Text>
                <StatusBadge label={TAX_POT.estimate} />
              </View>
              <Money value={pot.monthly} size="lg" />
              {caption ? (
                <Text textStyle="body.sm" color="secondary" tabular>
                  {caption}
                </Text>
              ) : null}
            </View>
          )}
          <View style={styles.group}>
            <OptionList
              label={TAX_POT.covers}
              hint={TAX_POT.coversHint}
              variant="segmented"
              options={[
                { value: "bills", label: TAX_POT.coversBills },
                { value: "payments", label: TAX_POT.coversPayments },
              ]}
              value={pot.payments ? "payments" : "bills"}
              busy={savingCovers}
              onChange={(value) => void saveCovers(value === "payments")}
              testID={`${testID}-covers`}
            />
            {coversError ? (
              <InlineAlert message={coversError} testID={`${testID}-covers-error`} />
            ) : null}
          </View>
          <View style={styles.group}>
            {pot.choices.length === 0 ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-no-choices`}>
                {TAX_POT.noChoices}
              </Text>
            ) : (
              <FormField label={TAX_POT.account} hint={pot.account ? undefined : TAX_POT.noAccount}>
                <SelectField
                  label={TAX_POT.account}
                  options={taxPotOptions(pot)}
                  value={chosen}
                  busy={saving}
                  onChange={(value) => {
                    setPicked(value);
                    setError(null);
                    setToast(null);
                  }}
                  testID={`${testID}-account`}
                />
              </FormField>
            )}
            {notSent ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-not-sent`}>
                {notSent}
              </Text>
            ) : null}
            {chosen === saved ? null : (
              <Button
                label={chosen === "" ? TAX_POT.remove : TAX_POT.save}
                variant="secondary"
                size="sm"
                style={styles.action}
                pending={saving}
                onPress={() => void save()}
                testID={`${testID}-save`}
              />
            )}
            {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
            {toast ? (
              <Toast key={toast.count} message={toast.message} testID={`${testID}-toast`} />
            ) : null}
          </View>
        </View>
      </Card>
      {rows.length > 0 ? (
        <DataList caption={headings.rows} captionHeading rows={rows} testID={`${testID}-bills`} />
      ) : null}
      {notes.length > 0 ? (
        <View style={styles.group} testID={`${testID}-notes`}>
          {notes.map((note) => (
            <Text key={note} textStyle="body.sm" color="secondary" tabular>
              {note}
            </Text>
          ))}
        </View>
      ) : null}
      {about.length > 0 ? (
        <CollapsibleDrawer
          label={TAX_POT.about}
          openLabel={TAX_POT.about}
          testID={`${testID}-about`}
        >
          <View style={styles.group}>
            {about.map((note) => (
              <Text key={note} textStyle="body.sm" color="secondary" tabular>
                {note}
              </Text>
            ))}
          </View>
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}

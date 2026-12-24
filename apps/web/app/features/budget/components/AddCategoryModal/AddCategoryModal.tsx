import { EDITOR } from "@flump/copy/budget";
import { ADD_CATEGORY } from "@flump/copy/budgetEdit";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { Button, controlProps, Dialog, FormActions, FormField, TextInput } from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "../../../../hooks/useFormCheck";
import {
  modalForm,
  suggestionChip,
  suggestionLabel,
  suggestionList,
} from "./AddCategoryModal.styles";

export interface AddCategoryModalProps {
  open: boolean;
  onClose: () => void;
  onAddCategory: (categoryName: string) => Promise<void> | void;
  existingCategories?: Array<string>;
}

export const AddCategoryModal: FC<AddCategoryModalProps> = ({
  open,
  onClose,
  onAddCategory,
  existingCategories = [],
}) => {
  const [categoryName, setCategoryName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { formRef, check } = useFormCheck();

  const normalizedExisting = new Set(existingCategories.map((c) => c.toLowerCase()));

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) {
      return;
    }
    const trimmed = categoryName.trim();
    check();
    if (!trimmed) {
      setError(ADD_CATEGORY.missing);
      return;
    }
    if (normalizedExisting.has(trimmed.toLowerCase())) {
      setError(ADD_CATEGORY.exists);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAddCategory(trimmed);
      setCategoryName("");
      onClose();
    } catch (error_) {
      setError(
        error_ instanceof Error && error_.message ? error_.message : EDITOR.addCategoryFailed,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      id="add-category-modal"
      open={open}
      title={ADD_CATEGORY.title}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose();
        }
      }}
    >
      <form
        ref={formRef}
        className={modalForm()}
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormField
          error={error ?? undefined}
          id="new-category-name-input"
          label={ADD_CATEGORY.name}
          required
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              maxLength={MAX_BUDGET_NAME_LENGTH}
              placeholder={ADD_CATEGORY.example}
              value={categoryName}
              onChange={(e) => {
                setCategoryName(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
            />
          )}
        </FormField>

        <div>
          <p className={suggestionLabel()}>{ADD_CATEGORY.suggestedHeading}</p>
          <div className={suggestionList()}>
            {ADD_CATEGORY.suggested.map((suggestion) => {
              const isExisting = normalizedExisting.has(suggestion.toLowerCase());
              return (
                <button
                  key={suggestion}
                  aria-pressed={categoryName.toLowerCase() === suggestion.toLowerCase()}
                  className={suggestionChip({
                    selected: categoryName.toLowerCase() === suggestion.toLowerCase(),
                  })}
                  disabled={isExisting}
                  type="button"
                  onClick={() => {
                    setCategoryName(suggestion);
                    setError(null);
                  }}
                >
                  {suggestion}
                </button>
              );
            })}
          </div>
        </div>

        <FormActions>
          <Button
            data-testid="cancel-new-category-btn"
            id="cancel-new-category-btn"
            type="button"
            variant="ghost"
            onClick={onClose}
          >
            {EDITOR.cancel}
          </Button>
          <Button
            data-testid="save-new-category-btn"
            id="save-new-category-btn"
            pending={saving}
            type="submit"
          >
            {ADD_CATEGORY.add}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};

import { ChoiceField } from "@/components/choice-field";
import { InputField, TextareaField } from "@/components/form-field";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import {
  FREE_TEXT_MAX_LENGTH,
  MANUAL_PAYMENT_METHODS,
  REFERENCE_MAX_LENGTH,
  type ManualPaymentMethod,
} from "@/lib/services/memberships/schemas";

const METHODS = MANUAL_PAYMENT_METHODS.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }));

type PaymentFieldsProps = {
  idPrefix: string;
  errors: Record<string, string>;
  onMethodChange: (method: ManualPaymentMethod) => void;
};

/** Method, reference, and note of a front-desk payment (record payment and extend). */
export function PaymentFields({ idPrefix, errors, onMethodChange }: PaymentFieldsProps) {
  return (
    <>
      <ChoiceField
        id={`${idPrefix}-method`}
        name="method"
        legend="How did they pay?"
        choices={METHODS}
        error={errors.method}
        required
        onChange={(value) => {
          const method = MANUAL_PAYMENT_METHODS.find((candidate) => candidate === value);
          if (method) onMethodChange(method);
        }}
      />
      <InputField
        id={`${idPrefix}-reference`}
        name="reference"
        label="Reference"
        optional
        hint="The receipt or transaction number."
        error={errors.reference}
        maxLength={REFERENCE_MAX_LENGTH}
        autoComplete="off"
      />
      <TextareaField
        id={`${idPrefix}-note`}
        name="note"
        label="Note"
        optional
        hint="For staff only. No email addresses, links or other personal data."
        error={errors.note}
        maxLength={FREE_TEXT_MAX_LENGTH}
        rows={2}
      />
    </>
  );
}

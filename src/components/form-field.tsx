import type { ComponentProps, ReactNode } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type FieldControlProps = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

type FieldProps = {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Adds "(optional)" to the label. */
  optional?: boolean;
};

/** The id of a text elsewhere in the form that describes the control too, read after its error and hint. */
type DescribedBy = { describedBy?: string };

/** "(optional)" after a name, e.g. in a field's label. */
export function OptionalMark() {
  return <span className="font-normal text-muted-foreground">(optional)</span>;
}

/**
 * Label, control, hint and error with the ids and ARIA wiring between them. The hint stays while
 * an error shows (it often says how to fix it); the control is described by the error first.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  optional,
  describedBy,
  children,
}: FieldProps & DescribedBy & { children: (control: FieldControlProps) => ReactNode }) {
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>
        {optional ? (
          <span>
            {label} <OptionalMark />
          </span>
        ) : (
          label
        )}
      </FieldLabel>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": [errorId, hintId, describedBy].filter(Boolean).join(" ") || undefined,
      })}
      {hintId ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
      {errorId ? (
        <FieldError id={errorId} role={undefined}>
          {error}
        </FieldError>
      ) : null}
    </Field>
  );
}

export function InputField({
  id,
  label,
  hint,
  error,
  optional,
  describedBy,
  ...input
}: FieldProps & DescribedBy & Omit<ComponentProps<typeof Input>, "id">) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} optional={optional} describedBy={describedBy}>
      {(control) => <Input {...input} {...control} />}
    </FormField>
  );
}

export function TextareaField({
  id,
  label,
  hint,
  error,
  optional,
  ...textarea
}: FieldProps & Omit<ComponentProps<typeof Textarea>, "id">) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} optional={optional}>
      {(control) => <Textarea {...textarea} {...control} />}
    </FormField>
  );
}

/**
 * A native checkbox with its label beside it, so it submits with the form before any script runs:
 * checked, it sends `value` (default "on") under `name`. Colored with the brand `primary` token.
 */
export function CheckboxField({
  id,
  label,
  className,
  ...checkbox
}: { id: string; label: string } & Omit<ComponentProps<"input">, "id" | "type">) {
  return (
    <Field orientation="horizontal" className="w-auto items-center">
      <input
        {...checkbox}
        id={id}
        type="checkbox"
        data-slot="checkbox"
        className={cn(
          "size-4 shrink-0 cursor-pointer rounded-[4px] accent-primary outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  optional,
  ...select
}: FieldProps & Omit<ComponentProps<typeof NativeSelect>, "id">) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} optional={optional}>
      {(control) => <NativeSelect {...select} {...control} />}
    </FormField>
  );
}

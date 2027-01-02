import type { ReactNode } from "react";
import { FieldError } from "@/components/ui/field";

export type Choice = { value: string; label: ReactNode };

type ChoiceFieldProps = {
  id: string;
  /** The form field's name, unique in its form. */
  name: string;
  legend: string;
  choices: readonly Choice[];
  error?: string;
  required?: boolean;
  onChange?: (value: string) => void;
};

/**
 * One choice out of a few, all in view: native radio buttons in a fieldset, so the arrow keys and the legend work as
 * the browser does them. Each radio covers its whole tile, which is as wide as its words or wider: the tiles of a row
 * share its width, up to 160 px each, and wrap onto the next. None is chosen at first; an error is read out with the radio
 * that gets the focus. `globals.css` gives the chosen one system colours in forced colours (`data-slot="segment"`).
 */
export function ChoiceField({ id, name, legend, choices, error, required, onChange }: ChoiceFieldProps) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <fieldset role="radiogroup" aria-required={required || undefined} aria-invalid={error ? true : undefined} className="group/choices min-w-0">
      <legend className="mb-2.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <label key={choice.value} className="relative grid max-w-40 grow text-[0.9375rem] font-medium">
            <input
              type="radio"
              data-slot="segment"
              name={name}
              value={choice.value}
              required={required}
              aria-describedby={errorId}
              onChange={onChange ? () => onChange(choice.value) : undefined}
              className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
            />
            <span
              data-slot="segment-label"
              className="grid min-h-12 pointer-fine:min-h-10.5 place-items-center rounded-xl border border-input px-3 text-center leading-tight whitespace-nowrap transition-colors group-aria-invalid/choices:border-destructive peer-checked:border-foreground peer-checked:bg-foreground peer-checked:font-semibold peer-checked:text-background peer-hover:not-peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid"
            >
              {choice.label}
            </span>
          </label>
        ))}
      </div>
      {errorId ? (
        <FieldError id={errorId} role={undefined} className="mt-2.5">
          {error}
        </FieldError>
      ) : null}
    </fieldset>
  );
}

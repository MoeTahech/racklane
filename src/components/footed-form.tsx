import type { ComponentProps, ReactNode, Ref } from "react";
import { FormAlert } from "./form-alert";

type FootedFormProps = Omit<ComponentProps<"form">, "method" | "className"> & {
  /** The submit button, across the footer. */
  button: ReactNode;
  /** What the server answered, above the button, so it is in view wherever the fields are scrolled to. */
  error?: string;
  /** The error's place, e.g. for a confirm dialog's `finalFocus`. */
  errorRef?: Ref<HTMLDivElement>;
  /** Said under the button, centered. */
  note?: ReactNode;
};

/**
 * A form whose submit button stays in view: its fields (`children`) scroll above a footer, and only when they don't fit.
 * It is a direct child of a `FormDialog`'s popup, either look, and reaches the popup's edges through its `--form-x` and
 * `--form-bottom`. In a `short:` window the whole popup scrolls instead.
 */
export function FootedForm({ button, error, errorRef, note, children, ...form }: FootedFormProps) {
  return (
    <form {...form} method="post" className="-mx-(--form-x) -mb-(--form-bottom) flex min-h-0 flex-1 flex-col short:flex-none">
      <div
        data-slot="form-fields"
        className="flex min-h-24 flex-1 scroll-py-8 flex-col gap-3 overflow-y-auto overscroll-contain px-(--form-x) pt-1 pb-3 [scrollbar-width:thin] *:shrink-0 short:flex-none short:overflow-visible"
      >
        {children}
      </div>
      <div data-slot="form-footer" className="flex shrink-0 flex-col gap-2 border-t px-(--form-x) pt-4 pb-(--form-bottom)">
        {/* Out of the flow while it is empty, so it takes no gap and can still hold the focus. */}
        <div ref={errorRef} tabIndex={-1} className={error ? "mb-1 outline-none" : "absolute outline-none"}>
          <FormAlert tone="error">{error}</FormAlert>
        </div>
        {button}
        {note ? <div className="text-center empty:hidden">{note}</div> : null}
      </div>
    </form>
  );
}

"use client";

import { useRef, useState, type ComponentProps } from "react";
import { PlusIcon } from "lucide-react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { OptionalMark, TextareaField } from "./form-field";

type NoteFieldProps = Omit<ComponentProps<typeof TextareaField>, "label" | "optional" | "ref">;

/**
 * An optional note behind an "Add a note (optional)" button that looks like a link: pressing it puts the field in the button's place and
 * focuses it, and an error on the note opens it too. It stays open from then on. The closed field is in the form, empty.
 */
export function NoteField({ error, ...textarea }: NoteFieldProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  if (error && !open) setOpen(true);

  function show() {
    flushSync(() => setOpen(true));
    field.current?.focus({ preventScroll: true });
    // The label and the hint come into view with it, where the fields scroll.
    wrapper.current?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      {open ? null : (
        <Button type="button" variant="quiet-link" className="self-start" onClick={show}>
          <PlusIcon />
          <span>
            Add a note <OptionalMark />
          </span>
        </Button>
      )}
      <div ref={wrapper} hidden={!open}>
        <TextareaField {...textarea} ref={field} label="Note" optional error={error} />
      </div>
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useOptimistic, useRef } from "react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

export type FilterOption = {
  /** The filter's name in the address, unique in the list; empty for the list without it. */
  id: string;
  label: string;
  href: string;
};

/**
 * One of a list's filters as a select, beside its `FilterChips`: choosing goes to the option's address at once, like
 * following a chip. What was chosen before the script had loaded is applied once it has. Paper says it with `PrintOnly`.
 */
export function FilterSelect({
  label,
  value,
  options,
  short = false,
}: {
  label: string;
  value: string;
  options: readonly FilterOption[];
  /** Cuts a long choice off, so several selects fit in the chips' row; the open list has it whole. */
  short?: boolean;
}) {
  const router = useRouter();
  const select = useRef<HTMLSelectElement>(null);
  // The choice shows at once; Back, a link and an answer that never came show what the address says.
  const [shown, show] = useOptimistic(value);

  function choose(id: string) {
    const option = options.find((candidate) => candidate.id === id);
    if (!option) return;
    startTransition(() => {
      show(id);
      router.push(option.href);
    });
  }

  const applyEarlyChoice = useEffectEvent(() => {
    const early = select.current?.value;
    if (early !== undefined && early !== value) choose(early);
  });
  useEffect(() => applyEarlyChoice(), []);

  return (
    <NativeSelect
      ref={select}
      aria-label={label}
      value={shown}
      autoComplete="off"
      onChange={(event) => choose(event.currentTarget.value)}
      className={cn(
        "shrink-0 print:hidden [&>select]:field-sizing-content [&>select]:rounded-full [&>select]:font-medium [&>select]:pointer-coarse:h-11",
        short && "[&>select]:max-w-31.5 [&>select]:text-ellipsis",
      )}
    >
      {options.map(({ id, label: name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

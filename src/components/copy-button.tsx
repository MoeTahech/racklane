"use client";

import { CopyIcon } from "lucide-react";
import { useState } from "react";
import { InlineStatus } from "./inline-status";
import { Button } from "./ui/button";

/** Copies `text` and says whether it worked. Browsers allow it only over HTTPS or on localhost. */
export function CopyButton({ text, children }: { text: string; children: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  async function copy() {
    setResult(null);
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="outline" onClick={copy}>
        <CopyIcon data-icon="inline-start" aria-hidden />
        {children}
      </Button>
      <InlineStatus tone={result === "failed" ? "error" : "success"}>
        {result === "copied" ? "Copied." : result === "failed" ? "Couldn't copy. Select the text and copy it yourself." : null}
      </InlineStatus>
    </div>
  );
}

"use client";

import { DownloadIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { CopyButton } from "./copy-button";
import { CheckboxField } from "./form-field";
import { Button } from "./ui/button";

const FILE_NAME = `${APP_NAME.toLowerCase()}-recovery-codes.txt`;

/** Long enough for the browser to have read the file before its address goes away. */
const FILE_LIFETIME_MS = 10_000;

function download(codes: readonly string[]) {
  const text = `${APP_NAME} recovery codes\nEach code works once.\n\n${codes.join("\n")}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), FILE_LIFETIME_MS);
}

/**
 * New recovery codes, which can't be shown again: Done waits for "I saved them", and until then the
 * browser asks before a reload or closing the tab.
 */
export function RecoveryCodes({ codes, onDone }: { codes: readonly string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  return (
    <div className="flex flex-col gap-5">
      <ul aria-label="Recovery codes" className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border p-4 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start gap-2">
        <CopyButton text={codes.join("\n")}>Copy codes</CopyButton>
        <Button type="button" variant="outline" onClick={() => download(codes)}>
          <DownloadIcon data-icon="inline-start" aria-hidden />
          Download
        </Button>
      </div>
      <CheckboxField
        id="saved"
        label="I saved these codes"
        checked={saved}
        onChange={(event) => setSaved(event.currentTarget.checked)}
      />
      <Button type="button" size="lg" disabled={!saved} onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

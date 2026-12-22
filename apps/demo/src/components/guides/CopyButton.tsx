"use client";
import { useEffect, useState } from "react";
import { useCopyFeedback } from "@/components/playground/useCopyFeedback";
import { trackDemoEvent, type GuideCopy } from "@/lib/analytics";

export function CopyButton({
  text,
  format,
  children,
}: {
  /** A function when the text is only known at the click. */
  text: string | (() => string);
  format: GuideCopy;
  children: string;
}) {
  const { copy, status, revision } = useCopyFeedback();
  const [seen, setSeen] = useState(0);
  const shown = status !== "idle" && revision !== seen;
  useEffect(() => {
    if (status !== "copied") return;
    // Clears the message, so that the next copy is announced again.
    const timer = setTimeout(() => setSeen(revision), 2000);
    return () => clearTimeout(timer);
  }, [status, revision]);
  return (
    <>
      <button
        type="button"
        className="guides-copy"
        aria-label={children}
        onClick={async () => {
          if (await copy(typeof text === "string" ? text : text()))
            trackDemoEvent({ name: "guide_copied", properties: { format } });
        }}
      >
        {shown && status === "copied" ? "Copied" : children}
      </button>
      <span
        role="status"
        className="guides-copy-status"
        data-failed={(shown && status === "failed") || undefined}
      >
        {shown &&
          (status === "copied"
            ? `Copied: ${children}`
            : "Copying is blocked here.")}
      </span>
    </>
  );
}

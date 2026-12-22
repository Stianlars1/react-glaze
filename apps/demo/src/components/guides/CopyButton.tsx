"use client";
import { useCopyFeedback } from "@/components/playground/useCopyFeedback";
import { trackDemoEvent, type GuideCopy } from "@/lib/analytics";

export function CopyButton({
  text,
  format,
  children,
}: {
  text: string;
  format: GuideCopy;
  children: string;
}) {
  const { copy, status, value } = useCopyFeedback();
  const done = status !== "idle" && value === text;
  return (
    <>
      <button
        type="button"
        className="guides-copy"
        onClick={async () => {
          if (await copy(text))
            trackDemoEvent({ name: "guide_copied", properties: { format } });
        }}
      >
        {done && status === "copied" ? "Copied" : children}
      </button>
      <span role="status" className="guides-copy-status">
        {done && (status === "copied" ? "Copied" : "Copying is blocked here.")}
      </span>
    </>
  );
}

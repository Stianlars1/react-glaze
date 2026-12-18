import type { ReactNode } from "react";
import { ChevronIcon } from "./icons";

export function StudioDetails({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description?: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <details className={className}>
      <summary>
        {title}
        {description && <span className="summary-detail">{description}</span>}
        <ChevronIcon />
      </summary>
      {children}
    </details>
  );
}

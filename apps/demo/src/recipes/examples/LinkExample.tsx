import { GlassLink } from "../GlassLink";
import type { Look } from "../looks";

export function LinkExample({ look }: { look?: Look }) {
  return (
    <GlassLink look={look} href="/components">
      Open the studio
      <span aria-hidden="true">→</span>
    </GlassLink>
  );
}

import { GlassLink } from "../GlassLink";

export function LinkExample() {
  return (
    <GlassLink href="/showcase">
      Open the showcase
      <span aria-hidden="true">→</span>
    </GlassLink>
  );
}

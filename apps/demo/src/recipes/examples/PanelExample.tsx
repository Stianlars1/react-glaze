"use client";
import { useState } from "react";
import { GlassPanel } from "../GlassPanel";
import type { Look } from "../looks";

export function PanelExample({ look }: { look?: Look }) {
  const [added, setAdded] = useState(false);
  return (
    <GlassPanel look={look} title="Funningur">
      <p>A village between steep green hills.</p>
      <button type="button" onClick={() => setAdded(!added)}>
        {added ? "Remove from trip" : "Add to trip"}
      </button>
    </GlassPanel>
  );
}

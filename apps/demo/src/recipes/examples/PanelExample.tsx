"use client";
import { useState } from "react";
import { GlassPanel } from "../GlassPanel";

export function PanelExample() {
  const [added, setAdded] = useState(false);
  return (
    <GlassPanel title="Funningur">
      <p>A village between steep green hills.</p>
      <button type="button" onClick={() => setAdded(!added)}>
        {added ? "Remove from trip" : "Add to trip"}
      </button>
    </GlassPanel>
  );
}

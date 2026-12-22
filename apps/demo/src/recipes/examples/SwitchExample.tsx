"use client";
import { useState } from "react";
import { GlassSwitch } from "../GlassSwitch";
import type { Look } from "../looks";

export function SwitchExample({ look }: { look?: Look }) {
  const [enabled, setEnabled] = useState(true);
  return (
    <div style={{ width: "min(100%, 320px)" }}>
      <GlassSwitch
        look={look}
        label="Notifications"
        checked={enabled}
        onCheckedChange={setEnabled}
      />
    </div>
  );
}

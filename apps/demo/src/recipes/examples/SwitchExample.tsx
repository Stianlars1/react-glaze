"use client";
import { useState } from "react";
import { GlassSwitch } from "../GlassSwitch";

export function SwitchExample() {
  const [enabled, setEnabled] = useState(true);
  return (
    <div style={{ width: "min(100%, 320px)" }}>
      <GlassSwitch
        label="Notifications"
        checked={enabled}
        onCheckedChange={setEnabled}
      />
    </div>
  );
}

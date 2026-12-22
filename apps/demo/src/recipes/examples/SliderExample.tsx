"use client";
import { useState } from "react";
import { GlassSlider } from "../GlassSlider";

export function SliderExample() {
  const [volume, setVolume] = useState(40);
  return (
    <div style={{ width: "min(100%, 320px)" }}>
      <GlassSlider
        label="Volume"
        value={volume}
        onValueChange={setVolume}
        surface="#f2f2f7"
      />
    </div>
  );
}

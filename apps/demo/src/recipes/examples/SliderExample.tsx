"use client";
import { useState } from "react";
import { GlassSlider } from "../GlassSlider";
import type { Look } from "../looks";

export function SliderExample({ look }: { look?: Look }) {
  const [volume, setVolume] = useState(40);
  return (
    <div style={{ width: "min(100%, 320px)" }}>
      {/* The slider has the same name, so this text is only for the eyes. */}
      <div
        aria-hidden="true"
        style={{ display: "flex", justifyContent: "space-between" }}
      >
        <span>Volume</span>
        <span>{volume}%</span>
      </div>
      <GlassSlider
        look={look}
        label="Volume"
        value={volume}
        valueText={`${volume}%`}
        onValueChange={setVolume}
      />
    </div>
  );
}

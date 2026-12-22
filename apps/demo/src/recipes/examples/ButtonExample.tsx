"use client";
import { useState } from "react";
import { GlassButton } from "../GlassButton";

export function ButtonExample() {
  const [saved, setSaved] = useState(false);
  return (
    <GlassButton aria-pressed={saved} onClick={() => setSaved(!saved)}>
      <span aria-hidden="true">{saved ? "★" : "☆"}</span>
      Save place
    </GlassButton>
  );
}

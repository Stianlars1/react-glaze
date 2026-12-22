"use client";
import { useState } from "react";
import { GlassButton } from "../GlassButton";
import type { Look } from "../looks";

export function ButtonExample({ look }: { look?: Look }) {
  const [saved, setSaved] = useState(false);
  const [liked, setLiked] = useState(false);
  return (
    <>
      <GlassButton
        look={look}
        aria-pressed={saved}
        onClick={() => setSaved(!saved)}
      >
        <span aria-hidden="true">{saved ? "★" : "☆"}</span>
        Save place
      </GlassButton>
      <GlassButton
        look={look}
        round
        aria-label="Like"
        aria-pressed={liked}
        onClick={() => setLiked(!liked)}
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill={liked ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinejoin="round"
        >
          <path d="M12 20.5C5 15.5 2.5 12 2.5 8.5a4.75 4.75 0 0 1 9.5-1.4 4.75 4.75 0 0 1 9.5 1.4c0 3.5-2.5 7-9.5 12z" />
        </svg>
      </GlassButton>
    </>
  );
}

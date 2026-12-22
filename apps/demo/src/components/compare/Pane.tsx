"use client";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { LiquidGlass } from "react-glaze";
import { installGpuTools } from "./gpu";
import { listen, type FromPane, type ToPane } from "./messages";
import { NO_REPORT, withMetrics, type Report } from "./report";
import { BACKDROPS, cssColors, glassProps, place, settingsOf } from "./state";

type Shown = Extract<ToPane, { type: "show" }>;
const send = (message: FromPane) =>
  parent.postMessage(message, location.origin);
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** One side of the comparison. It runs in a frame with its own GPU device. */
export function Pane() {
  const [shown, setShown] = useState<Shown>();
  const lose = useRef<() => void>(undefined);
  useEffect(() => {
    // Opened on its own, there is nobody to say what to show.
    if (parent === window) return location.replace("/compare");
    lose.current ??= installGpuTools(
      new URLSearchParams(location.search).has("webgl"),
    );
    const stop = listen<ToPane>(
      () => parent,
      (message) => {
        if (message.type === "show") setShown(message);
        else if (message.type === "lose") lose.current?.();
      },
    );
    send({ type: "hello" });
    return stop;
  }, []);
  return shown ? <Scene {...shown} /> : null;
}

function Scene({ side, backdrop, position }: Shown) {
  const stage = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLButtonElement>(null);
  const grab = useRef<{ id: number; x: number; y: number }>(null);
  const started = useRef(0);
  const failed = useRef(0);
  const report = useRef(NO_REPORT);
  const { engine } = settingsOf(side);
  const update = (next: Partial<Report>) => {
    report.current = { ...report.current, ...next };
    send({ type: "report", report: report.current });
  };
  useEffect(() => {
    // A preset with another engine mounts the glass again.
    started.current = performance.now();
    failed.current = 0;
    report.current = NO_REPORT;
    send({ type: "report", report: NO_REPORT });
  }, [engine]);
  const { src } = BACKDROPS[backdrop];

  /** How far the glass can move from the middle, in pixels. */
  const room = () => {
    const { clientWidth, clientHeight } = stage.current!;
    const { offsetWidth, offsetHeight } = glass.current!;
    return {
      x: Math.max(1, (clientWidth - offsetWidth) / 2 - 8),
      y: Math.max(1, (clientHeight - offsetHeight) / 2 - 8),
    };
  };
  const release = (event: PointerEvent) => {
    if (grab.current?.id === event.pointerId) grab.current = null;
  };

  return (
    <div ref={stage} className="compare-scene" data-backdrop={backdrop}>
      {src && <Image src={src} alt="" fill preload sizes="max(100vw, 150vh)" />}
      {backdrop === "text" && (
        <div aria-hidden="true" className="compare-text">
          {Array.from({ length: 24 }, (_, line) => (
            <p key={line}>
              The quick brown fox jumps over the lazy dog, line {line + 1}.
            </p>
          ))}
        </div>
      )}
      <LiquidGlass
        as="button"
        type="button"
        ref={glass}
        {...glassProps(side)}
        shape="pill"
        className="compare-glass"
        style={
          {
            ...cssColors(side),
            "--x": position.x,
            "--y": position.y,
          } as CSSProperties
        }
        aria-label="Liquid glass. Drag it, or move it with the arrow keys"
        onReady={() => {
          const now = performance.now();
          const { calls, first } = report.current;
          // onMetrics comes at most twice a second and may skip a restart, so
          // read the name that the renderer writes on its canvas here.
          const layer = glass.current?.querySelector<HTMLElement>(
            "[data-liquid-layer]",
          );
          update({
            backend: layer?.dataset.renderer ?? "three-webgl2",
            calls: calls + 1,
            first: started.current ? now - started.current : first,
            recovered: failed.current ? now - failed.current : undefined,
            error: "",
          });
          started.current = failed.current = 0;
        }}
        onError={(error) => {
          failed.current ||= performance.now();
          update({ backend: "", error: error.message });
        }}
        onMetrics={(metrics) => update(withMetrics(report.current, metrics))}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const { x, y } = room();
          grab.current = {
            id: event.pointerId,
            x: event.clientX - position.x * x,
            y: event.clientY - position.y * y,
          };
        }}
        onPointerMove={(event) => {
          const from = grab.current;
          if (from?.id !== event.pointerId) return;
          const { x, y } = room();
          send({
            type: "move",
            position: place(
              (event.clientX - from.x) / x,
              (event.clientY - from.y) / y,
            ),
          });
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          const arrow = ARROWS[event.key];
          if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          const step = event.shiftKey ? 0.25 : 0.05;
          send({ type: "nudge", by: { x: arrow[0] * step, y: arrow[1] * step } });
        }}
      >
        Liquid glass
      </LiquidGlass>
    </div>
  );
}

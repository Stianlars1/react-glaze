import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { LiquidGlass, PRESETS } from "react-glaze";
import { useCustomBackground } from "./useCustomBackground";
import { Slider } from "./Slider";

const defaults = PRESETS["slider-study"];
const width = 1920,
  height = 1080,
  center = 942,
  mid = 537,
  rx = 394,
  ry = 257;
const clamp = (n: number) => Math.max(rx, Math.min(width - rx, n));

function drawTrack(canvas: HTMLCanvasElement, end: number, x: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const paper = ctx.createLinearGradient(0, 0, width, 0);
  paper.addColorStop(0, "#888991");
  paper.addColorStop(0.54, "#bdbdc4");
  paper.addColorStop(1, "#e2e2e5");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(15,15,28,.08)";
  ctx.fillRect(0, 486, width, 118);
  const blue = ctx.createLinearGradient(0, 0, center, 0);
  blue.addColorStop(0, "#002e7a");
  blue.addColorStop(1, "#006ebb");
  ctx.fillStyle = blue;
  ctx.beginPath();
  ctx.roundRect(-90, 486, end + 90, 118, 59);
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = "rgba(22,21,34,.15)";
  ctx.lineWidth = 105;
  ctx.shadowBlur = 92;
  ctx.shadowColor = "black";
  ctx.shadowOffsetX = width * 2;
  ctx.beginPath();
  ctx.roundRect(x - rx - width * 2, mid - ry + 102, rx * 2, ry * 2, ry);
  ctx.stroke();
  ctx.restore();
}

export function SliderStudy({ onUsePreset }: { onUsePreset: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const revision = useRef(0);
  const pointer = useRef<{ id: number; dx: number } | null>(null);
  const [x, setX] = useState(center);
  const [fixed, setFixed] = useState<number | null>(center);
  const [jelly, setJelly] = useState(defaults.jelly),
    [press, setPress] = useState(defaults.pressLift);
  const [dispersion, setDispersion] = useState(defaults.dispersion),
    [edge, setEdge] = useState(defaults.edgeLight);
  const [split, setSplit] = useState(50);
  const [error, setError] = useState("");
  const ref = useCustomBackground();
  const source = useCallback(() => {
    const image = canvas.current;
    return image
      ? {
          image,
          bounds: image.getBoundingClientRect(),
          revision: revision.current,
        }
      : null;
  }, []);
  useLayoutEffect(() => {
    if (canvas.current) {
      drawTrack(canvas.current, (fixed ?? x) + 43, x);
      revision.current++;
    }
  }, [fixed, x]);
  const position = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return ((e.clientX - r.left) * width) / r.width;
  };
  const align = () => {
    setX(center);
    setFixed(center);
    setSplit(50);
  };
  return (
    <div className="editor-layout slider-study">
      <div className="preview-panel">
        <div className="study-heading">
          <h3>Refraction study</h3>
          <a
            href="https://developer.apple.com/videos/play/wwdc2025/219/?time=267"
            target="_blank"
            rel="noopener noreferrer"
          >
            Watch Apple&apos;s slider at 04:27 ↗
          </a>
        </div>
        <div className="study-frame">
          <canvas
            ref={canvas}
            width={width}
            height={height}
            aria-hidden="true"
          />
          <LiquidGlass
            as="button"
            type="button"
            role="slider"
            aria-label="Glass position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((100 * (x - rx)) / (width - 2 * rx))}
            getBackdrop={source}
            preset="slider-study"
            className="study-thumb"
            jelly={jelly}
            pressLift={press}
            dispersion={dispersion}
            edgeLight={edge}
            onError={(e) => setError(e.message)}
            onReady={() => setError("")}
            style={{
              left: ((x - rx) / width) * 100 + "%",
              top: ((mid - ry) / height) * 100 + "%",
              width: ((2 * rx) / width) * 100 + "%",
              height: ((2 * ry) / height) * 100 + "%",
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              pointer.current = { id: e.pointerId, dx: x - position(e) };
            }}
            onPointerMove={(e) => {
              if (pointer.current?.id === e.pointerId)
                setX(clamp(position(e) + pointer.current.dx));
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
            }}
            onKeyDown={(e) => {
              const next: Record<string, number> = {
                ArrowLeft: x - 12,
                ArrowRight: x + 12,
                Home: rx,
                End: width - rx,
              };
              if (Object.hasOwn(next, e.key)) {
                e.preventDefault();
                setX(clamp(next[e.key]));
              }
            }}
          />
          {ref.image && (
            <div
              className="study-reference"
              style={{ width: split + "%" }}
              aria-label="Local reference"
              role="img"
            >
              <div style={{ backgroundImage: `url("${ref.image.src}")` }} />
            </div>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {ref.image && (
          <Slider
            label="Reference on the left"
            unit="%"
            value={split}
            min={0}
            max={100}
            step={1}
            onChange={setSplit}
          />
        )}
        <div className="study-actions">
          <button
            type="button"
            aria-pressed={fixed !== null}
            onClick={() => setFixed(fixed === null ? x : null)}
          >
            Lock blue fill
          </button>
          <button type="button" onClick={align}>
            Align
          </button>
          <label className="study-upload">
            Choose reference
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void ref.load(file).then((loaded) => {
                    if (loaded) align();
                  });
              }}
            />
          </label>
          {ref.image && (
            <button type="button" onClick={ref.remove}>
              Remove image
            </button>
          )}
        </div>
        <p className="control-note" aria-live="polite">
          {ref.error ||
            (ref.image
              ? "Your image is on the left. The live renderer is on the right."
              : "Drag the thumb across the blue edge. Choose a 16:9 image for a split comparison. Files stay in this tab.")}
        </p>
      </div>
      <aside className="inspector">
        <div className="inspector-title">
          <h2>Slider study</h2>
          <button
            type="button"
            onClick={() => {
              align();
              setJelly(defaults.jelly);
              setPress(defaults.pressLift);
              setDispersion(defaults.dispersion);
              setEdge(defaults.edgeLight);
            }}
          >
            Reset
          </button>
        </div>
        <div className="control-section">
          <Slider
            label="Dispersion"
            value={dispersion}
            onChange={setDispersion}
            min={0}
            max={0.02}
            step={0.001}
          />
          <Slider
            label="Edge light"
            value={edge}
            onChange={setEdge}
            min={0}
            max={2}
            step={0.05}
          />
          <Slider
            label="Jelly"
            value={jelly}
            onChange={setJelly}
            min={0}
            max={1}
            step={0.01}
          />
          <Slider
            label="Press lift"
            value={press}
            onChange={setPress}
            min={0}
            max={1}
            step={0.01}
          />
          <button type="button" onClick={onUsePreset}>
            Use default preset in editor
          </button>
          <p className="control-note">
            Applies the original glass settings. The track, shadow and local
            reference stay in this study.
          </p>
        </div>
      </aside>
    </div>
  );
}

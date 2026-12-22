"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { CopyButton } from "@/components/guides/CopyButton";
import { LOOK_NOTES, PRESET_NOTES } from "@/guides/content";
import { listen, type FromPane, type Report, type ToPane } from "./messages";
import {
  BACKDROPS,
  change,
  COLOR_EFFECT,
  decodeState,
  DEFAULT_STATE,
  encodeState,
  LOOK_NAMES,
  MIDDLE,
  place,
  PRESET_NAMES,
  settingsOf,
  SIDES,
  SLIDERS,
  toJsx,
  type Backdrop,
  type Changes,
  type CompareState,
  type Position,
  type Setup,
  type Side,
  type SideName,
} from "./state";

const ENGINES: Record<string, string> = {
  "contour-webgpu": "WebGPU",
  "contour-webgl2": "WebGL2",
  "three-webgl2": "WebGL2, physical",
};
const number = (value: number) => Number(value.toFixed(3));
const time = (value?: number) =>
  value === undefined ? "-" : `${Math.round(value)} ms`;
/** Browsers round their clock, so a short draw is often reported as 0. */
const drawTime = (value?: number) =>
  value === undefined
    ? "-"
    : value < 0.1
      ? "under 0.1 ms"
      : `${value.toFixed(1)} ms`;
const useOf = (setup: Setup) =>
  setup.startsWith("look:")
    ? LOOK_NOTES[setup.slice(5) as keyof typeof LOOK_NOTES].use
    : PRESET_NOTES[setup as keyof typeof PRESET_NOTES];

function Frame({
  name,
  side,
  backdrop,
  position,
  frame,
  onMove,
  onReport,
}: {
  name: SideName;
  side: Side;
  backdrop: Backdrop;
  position: Position;
  frame: RefObject<HTMLIFrameElement | null>;
  onMove: (move: (from: Position) => Position) => void;
  onReport: (report?: Report) => void;
}) {
  const latest = useRef<ToPane>(null);
  const handlers = useRef({ onMove, onReport });
  useEffect(() => {
    handlers.current = { onMove, onReport };
  });
  useEffect(() => {
    latest.current = { type: "show", side, backdrop, position };
    frame.current?.contentWindow?.postMessage(latest.current, location.origin);
  }, [frame, side, backdrop, position]);
  useEffect(
    () =>
      listen<FromPane>(
        () => frame.current?.contentWindow,
        (message) => {
          if (message.type === "move") handlers.current.onMove(() => message.position);
          else if (message.type === "nudge")
            handlers.current.onMove(({ x, y }) =>
              place(x + message.by.x, y + message.by.y),
            );
          else if (message.type === "report")
            handlers.current.onReport(message.report);
          else if (message.type === "hello") {
            // The page in the frame is new, so its old numbers are gone.
            handlers.current.onReport(undefined);
            frame.current?.contentWindow?.postMessage(
              latest.current,
              location.origin,
            );
          }
        },
      ),
    [frame],
  );
  return (
    <div className="compare-frame">
      <iframe
        ref={frame}
        src={`/compare/pane${side.webgl ? "?webgl" : ""}`}
        title={`Glass ${name.toUpperCase()}`}
      />
      <span aria-hidden="true">{name.toUpperCase()}</span>
    </div>
  );
}

/** One plain sentence about what the library just reported. */
function describe(side: Side, report?: Report) {
  if (!report || (!report.calls && !report.error)) return "Starting.";
  if (!report.backend)
    return report.calls
      ? "The GPU is gone. The CSS background shows until the glass is back."
      : `No glass here: ${report.error}. The CSS background shows instead.`;
  if (report.recovered !== undefined)
    return `The glass came back in ${time(report.recovered)}.`;
  if (report.backend === "three-webgl2")
    return "This preset is always drawn with WebGL2.";
  if (!side.webgl && report.backend === "contour-webgl2")
    return "WebGPU did not start in this browser, so WebGL2 took over.";
  return "The glass is running.";
}

function SidePanel({
  name,
  side,
  report,
  onSide,
  onLose,
}: {
  name: SideName;
  side: Side;
  report?: Report;
  onSide: (side: Side) => void;
  onLose: () => void;
}) {
  const title = name.toUpperCase();
  return (
    <section className="compare-side" aria-label={`Side ${title}`}>
      <label>
        Setup for {title}
        <select
          value={side.setup}
          onChange={(event) =>
            onSide({
              ...side,
              setup: event.target.value as Setup,
              changes: {},
            })
          }
        >
          <optgroup label="Looks">
            {LOOK_NAMES.map((look) => (
              <option key={look} value={`look:${look}`}>
                {LOOK_NOTES[look].title}
              </option>
            ))}
          </optgroup>
          <optgroup label="Presets">
            {PRESET_NAMES.map((preset) => (
              <option key={preset}>{preset}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <label>
        Engine for {title}
        <select
          value={side.webgl ? "webgl" : "auto"}
          onChange={(event) =>
            onSide({ ...side, webgl: event.target.value === "webgl" })
          }
        >
          <option value="auto">WebGPU first</option>
          <option value="webgl">WebGL2 only</option>
        </select>
      </label>
      <p className="compare-use">{useOf(side.setup)}</p>
      <dl>
        <div>
          <dt>Runs on</dt>
          <dd>{report?.backend ? ENGINES[report.backend] : "-"}</dd>
        </div>
        <div>
          <dt>Time to onReady</dt>
          <dd>{time(report?.first)}</dd>
        </div>
        <div>
          <dt>onReady calls</dt>
          <dd>{report?.calls ?? 0}</dd>
        </div>
        <div>
          <dt>Last draw</dt>
          <dd>{drawTime(report?.draw)}</dd>
        </div>
      </dl>
      <p role="status" className="compare-status">
        {describe(side, report)}
      </p>
      <button
        type="button"
        className="guides-copy"
        disabled={!report?.backend}
        onClick={onLose}
      >
        Lose the GPU on {title}
      </button>
    </section>
  );
}

export function Compare() {
  const params = useSearchParams();
  const [state, setState] = useState<CompareState>(() =>
    decodeState(params.get("config")),
  );
  const [target, setTarget] = useState<SideName | "both">("both");
  const [reports, setReports] = useState<Partial<Record<SideName, Report>>>({});
  const [run, setRun] = useState(0);
  const frames = {
    a: useRef<HTMLIFrameElement>(null),
    b: useRef<HTMLIFrameElement>(null),
  };
  const group = useId();
  const sides = target === "both" ? SIDES : [target];

  useEffect(() => {
    // Safari limits how often the address may change, so wait for a pause.
    const timer = setTimeout(() => {
      const url = new URL(location.href);
      if (state === DEFAULT_STATE) url.searchParams.delete("config");
      else url.searchParams.set("config", encodeState(state));
      if (url.href !== location.href)
        history.replaceState(history.state, "", url);
    }, 300);
    return () => clearTimeout(timer);
  }, [state]);

  const set = (next: Partial<CompareState>) =>
    setState((current) => ({ ...current, ...next }));
  const setChanges = (changes: Changes) =>
    setState((current) => ({
      ...current,
      ...Object.fromEntries(
        sides.map((name) => [name, change(current[name], changes)]),
      ),
    }));
  const settings = { a: settingsOf(state.a), b: settingsOf(state.b) };
  const code = { a: toJsx(state.a), b: toJsx(state.b) };
  /** Both values when they differ, or one when they are equal. */
  const both = <Value,>(a: Value, b: Value) =>
    a === b ? String(a) : `A ${a}, B ${b}`;

  return (
    <>
      <div className="compare-frames">
        {SIDES.map((name) => (
          <Frame
            // A new page gives the side a fresh start, and with it a fresh GPU.
            key={`${name}-${state[name].webgl}-${run}`}
            name={name}
            side={state[name]}
            backdrop={state.backdrop}
            position={state.position}
            frame={frames[name]}
            onMove={(move) =>
              setState((current) => ({
                ...current,
                position: move(current.position),
              }))
            }
            onReport={(report) =>
              setReports((current) => ({ ...current, [name]: report }))
            }
          />
        ))}
      </div>
      <p className="guides-hint">
        Drag either glass, or focus it and use the arrow keys. The other one
        follows.
      </p>

      <div className="compare-sides">
        {SIDES.map((name) => (
          <SidePanel
            key={name}
            name={name}
            side={state[name]}
            report={reports[name]}
            onSide={(side) => set({ [name]: side })}
            onLose={() =>
              frames[name].current?.contentWindow?.postMessage(
                { type: "lose" } satisfies ToPane,
                location.origin,
              )
            }
          />
        ))}
      </div>

      <div className="guides-toolbar compare-toolbar">
        <fieldset className="guides-choice">
          <legend>Background</legend>
          {(Object.keys(BACKDROPS) as Backdrop[]).map((name) => (
            <label key={name}>
              <input
                type="radio"
                name={`${group}-backdrop`}
                checked={state.backdrop === name}
                onChange={() => set({ backdrop: name })}
              />
              {BACKDROPS[name].title}
            </label>
          ))}
        </fieldset>
        <fieldset className="guides-choice">
          <legend>The sliders change</legend>
          {(["both", ...SIDES] as const).map((name) => (
            <label key={name}>
              <input
                type="radio"
                name={`${group}-target`}
                checked={target === name}
                onChange={() => setTarget(name)}
              />
              {name === "both" ? "Both sides" : `Only ${name.toUpperCase()}`}
            </label>
          ))}
        </fieldset>
      </div>

      <p className="guides-hint compare-reduced">
        Your system asks for less motion, so jelly and pressLift are off.
      </p>
      <div className="compare-props">
        {SLIDERS.map(({ name, min, max, step, effect }) => {
          const value = both(
            number(settings.a[name]),
            number(settings.b[name]),
          );
          return (
            <div key={name}>
              <label htmlFor={`${group}-${name}`}>
                <code>{name}</code>
                <span>{value}</span>
              </label>
              <input
                id={`${group}-${name}`}
                type="range"
                aria-label={name}
                aria-valuetext={value}
                aria-describedby={`${group}-${name}-effect`}
                min={min}
                max={max}
                step={step}
                value={settings[sides[0]][name]}
                onChange={(event) =>
                  setChanges({ [name]: event.target.valueAsNumber })
                }
              />
              <p id={`${group}-${name}-effect`}>{effect}</p>
            </div>
          );
        })}
        <div>
          <label htmlFor={`${group}-color`}>
            <code>color</code>
            <span>{both(settings.a.color, settings.b.color)}</span>
          </label>
          <input
            id={`${group}-color`}
            type="color"
            aria-label="color"
            aria-describedby={`${group}-color-effect`}
            value={settings[sides[0]].color}
            onChange={(event) => setChanges({ color: event.target.value })}
          />
          <p id={`${group}-color-effect`}>{COLOR_EFFECT}</p>
        </div>
      </div>

      <div className="compare-actions">
        <CopyButton
          text={() => {
            const url = new URL(location.pathname, location.origin);
            url.searchParams.set("config", encodeState(state));
            return url.href;
          }}
          format="link"
        >
          Copy link
        </CopyButton>
        <button
          type="button"
          className="guides-copy"
          onClick={() => set({ a: state.b, b: state.a })}
        >
          Swap A and B
        </button>
        <button
          type="button"
          className="guides-copy"
          onClick={() => set({ position: MIDDLE })}
        >
          Center the glass
        </button>
        <button
          type="button"
          className="guides-copy"
          onClick={() => setRun(run + 1)}
        >
          Start both again
        </button>
        <button
          type="button"
          className="guides-copy"
          onClick={() => {
            setState(DEFAULT_STATE);
            setTarget("both");
          }}
        >
          Reset
        </button>
      </div>

      <div className="compare-code">
        {SIDES.map((name) => (
          <div key={name}>
            <pre
              tabIndex={0}
              role="group"
              aria-label={`Code for ${name.toUpperCase()}`}
            >
              <code>{code[name]}</code>
            </pre>
            <CopyButton text={code[name]} format="jsx">
              {`Copy the code for ${name.toUpperCase()}`}
            </CopyButton>
          </div>
        ))}
      </div>
    </>
  );
}

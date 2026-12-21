"use client";
import {
  createElement,
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { REFERENCE, resolveSettings } from "./presets.js";
import { normalizeRimLight } from "./rim-light.js";
import { RimLight } from "./RimLight.js";
import type {
  GlassOptions,
  GlassTag,
  GlassHandle,
  GlassCallbacks,
  LiquidGlassComponent,
} from "./types.js";

import { isRatioShape, shapeStyles } from "./shapes.js";

const ownKeys = [
  ...Object.keys(REFERENCE),
  "preset",
  "rimLight",
  "getBackdrop",
  "width",
  "height",
  "onReady",
  "onError",
  "onMetrics",
  "as",
  "children",
];
type InternalProps = GlassOptions &
  HTMLAttributes<HTMLElement> & { as?: GlassTag; children?: ReactNode };
export const LiquidGlass = forwardRef<HTMLElement, InternalProps>(
  function LiquidGlass(props, forwardedRef) {
    const {
      as = "div",
      width,
      height,
      children,
      style,
      onReady,
      onError,
      onMetrics,
      rimLight,
    } = props;
    const host = useRef<HTMLElement | null>(null),
      canvas = useRef<HTMLCanvasElement | null>(null),
      handle = useRef<GlassHandle | null>(null);
    const settingsKey = JSON.stringify(resolveSettings(props));
    const settings = useMemo(() => resolveSettings(props), [settingsKey]);
    const rimKey = JSON.stringify(normalizeRimLight(rimLight));
    const rimSettings = useMemo(() => normalizeRimLight(rimLight), [rimKey]);
    const engine = settings.engine;
    const source = props.getBackdrop;
    const latest = useRef({
      settings,
      source,
      callbacks: { onReady, onError, onMetrics } as GlassCallbacks,
    });
    latest.current = {
      settings,
      source,
      callbacks: { onReady, onError, onMetrics },
    };
    // Mount again when a source appears or goes, not when an inline callback
    // changes identity. The engine follows a changed callback in update().
    const usesSource =
      Boolean(source) &&
      engine === "contour" &&
      settings.contentMode === "sharp";
    // A new key gives the engine an unused canvas after a change of backend.
    // It arrives through update(), so the engine keeps that backend.
    const [canvasKey, setCanvasKey] = useState(0);
    const setHost = useCallback(
      (node: HTMLElement | null) => {
        host.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      },
      [forwardedRef],
    );
    useEffect(() => {
      let cancelled = false;
      let instance: GlassHandle | undefined;
      Promise.all([
        import("./engine/index.js"),
        engine === "physical"
          ? import("./engine/pool.js").then((m) => m.RendererPool)
          : undefined,
      ])
        .then(([{ mountGlass }, legacy]) => {
          if (cancelled || !host.current || !canvas.current) return;
          instance = mountGlass(
            host.current,
            canvas.current,
            latest.current.settings,
            latest.current.callbacks,
            legacy,
            latest.current.source,
            () => {
              if (!cancelled) setCanvasKey((key) => key + 1);
            },
          );
          handle.current = instance;
        })
        .catch((error) => {
          if (!cancelled)
            latest.current.callbacks.onError?.(
              error instanceof Error ? error : new Error(String(error)),
            );
        });
      return () => {
        cancelled = true;
        instance?.dispose();
        if (handle.current === instance) handle.current = null;
      };
    }, [as, engine, usesSource]);
    useEffect(() => {
      handle.current?.update(
        settings,
        { onReady, onError, onMetrics },
        source,
        canvas.current ?? undefined,
      );
    }, [settings, source, onReady, onError, onMetrics, canvasKey]);
    const domProps = { ...props } as Record<string, unknown>;
    for (const key of ownKeys) delete domProps[key];
    const hostStyle: CSSProperties & { "--liquid-radius": string } = {
      "--liquid-radius": `${settings.radius}px`,
      width,
      height:
        isRatioShape(settings.shape) && width !== undefined
          ? undefined
          : height,
      ...style,
      isolation: "isolate",
    };
    const element = createElement(
      as,
      {
        ...(as === "button" ? { type: "button" } : {}),
        ...domProps,
        ref: setHost,
        style: hostStyle,
        "data-liquid-host": "",
        "data-liquid-engine": engine,
        "data-liquid-shape": settings.shape,
        "data-liquid-mode": settings.contentMode,
        "data-liquid-enabled": String(settings.enabled),
      },
      createElement("canvas", {
        key: `${engine}-${canvasKey}`,
        ref: canvas,
        "data-liquid-layer": "",
        "aria-hidden": true,
        style: {
          position: "absolute",
          inset: -24,
          width: "calc(100% + 48px)",
          height: "calc(100% + 48px)",
          maxWidth: "none",
          pointerEvents: "none",
          zIndex: settings.contentMode === "sharp" ? -1 : 1,
          display: settings.enabled ? "block" : "none",
        },
      }),
      children,
      settings.enabled && rimSettings
        ? createElement(RimLight, { host, settings: rimSettings, onError })
        : null,
    );
    return createElement(
      Fragment,
      null,
      createElement(
        "style",
        { href: "liquid-glass-shapes-v1", precedence: "liquid-glass" },
        shapeStyles,
      ),
      element,
    );
  },
) as LiquidGlassComponent;

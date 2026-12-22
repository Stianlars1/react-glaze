"use client";
import { useCallback, useRef, type CSSProperties } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassSlider.module.css";
import { LOOKS, type Look } from "./looks";

const THUMB = 37; // The same width as in the CSS file.
const TRACK = 6;
const MARGIN = 24; // Room for the lifted thumb outside the slider.

type Props = {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** Read aloud instead of the number, such as "40%". */
  valueText?: string;
  look?: Look;
  /** The solid color behind the slider. The glass shows this color. */
  surface?: string;
};

export function GlassSlider({
  label,
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  valueText,
  look = LOOKS.daylight,
  surface = look.colors["--card"],
}: Props) {
  const fill = look.colors["--accent"];
  const rail = look.colors["--rail"];
  const input = useRef<HTMLInputElement>(null);
  const picture = useRef<{
    image: HTMLCanvasElement;
    key: string;
    revision: number;
  }>(null);

  // The glass asks for this picture on every visible frame, so the filled part
  // follows the finger without waiting for a new capture of the page.
  const getBackdrop = useCallback(() => {
    if (!input.current) return null;
    picture.current ??= {
      image: document.createElement("canvas"),
      key: "",
      revision: 0,
    };
    const current = picture.current;
    const box = input.current.getBoundingClientRect();
    const { valueAsNumber } = input.current;
    const position = max > min ? (valueAsNumber - min) / (max - min) : 0;
    const width = box.width + MARGIN * 2;
    const height = box.height + MARGIN * 2;
    const key = [
      width,
      height,
      position,
      surface,
      fill,
      rail,
      devicePixelRatio,
    ].join();
    if (key !== current.key) {
      const { image } = current;
      image.width = Math.round(width * devicePixelRatio);
      image.height = Math.round(height * devicePixelRatio);
      const context = image.getContext("2d");
      if (!context) return null;
      context.scale(devicePixelRatio, devicePixelRatio);
      // Paint every pixel. The glass draws transparent pixels as black.
      context.fillStyle = surface;
      context.fillRect(0, 0, width, height);
      context.beginPath();
      context.roundRect(MARGIN, (height - TRACK) / 2, box.width, TRACK, 3);
      context.clip();
      context.fillStyle = rail;
      context.fillRect(0, 0, width, height);
      context.fillStyle = fill;
      const end = position * (box.width - THUMB) + THUMB / 2;
      context.fillRect(0, 0, MARGIN + end, height);
      current.key = key;
      current.revision += 1;
    }
    return {
      image: current.image,
      revision: current.revision,
      bounds: {
        left: box.left - MARGIN,
        top: box.top - MARGIN,
        width,
        height,
      },
    };
  }, [min, max, surface, fill, rail]);

  return (
    <div
      className={styles.slider}
      style={
        {
          ...look.colors,
          "--position": max > min ? (value - min) / (max - min) : 0,
        } as CSSProperties
      }
    >
      {/* The native input owns pointer, touch, keyboard and form behavior. */}
      <input
        ref={input}
        type="range"
        aria-label={label}
        aria-valuetext={valueText}
        className={styles.input}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.valueAsNumber)}
      />
      <span className={styles.track} aria-hidden="true" />
      <LiquidGlass
        as="span"
        preset="slider-study"
        enabled={look.glass.enabled}
        getBackdrop={getBackdrop}
        className={styles.thumb}
        aria-hidden="true"
      >
        <span className={styles.cover} />
      </LiquidGlass>
    </div>
  );
}

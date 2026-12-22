"use client";
import type { ComponentPropsWithoutRef } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassButton.module.css";
import { LOOKS, type Look } from "./looks";

type Props = Omit<ComponentPropsWithoutRef<"button">, "color" | "onError"> & {
  look?: Look;
  /** A circle for one icon. Give it an aria-label. */
  round?: boolean;
};

export function GlassButton({
  look = LOOKS.daylight,
  round = false,
  className = "",
  style,
  ...props
}: Props) {
  return (
    <LiquidGlass
      as="button"
      type="button"
      {...look.glass}
      shape={round ? "circle" : "pill"}
      pressLift={0.14}
      className={`${styles.button} ${round ? styles.round : ""} ${className}`}
      style={{ ...look.colors, ...style }}
      {...props}
    />
  );
}

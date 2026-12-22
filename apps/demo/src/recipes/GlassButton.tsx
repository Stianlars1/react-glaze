"use client";
import type { ComponentPropsWithoutRef } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassButton.module.css";

type Props = Omit<ComponentPropsWithoutRef<"button">, "color" | "onError">;

export function GlassButton({ className = "", ...props }: Props) {
  return (
    <LiquidGlass
      as="button"
      type="button"
      preset="frosted"
      transmission={0.5}
      shape="pill"
      pressLift={0.14}
      className={`${styles.button} ${className}`}
      {...props}
    />
  );
}

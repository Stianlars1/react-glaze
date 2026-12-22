import type { ComponentPropsWithoutRef } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassLink.module.css";
import { LOOKS, type Look } from "./looks";

type Props = Omit<ComponentPropsWithoutRef<"a">, "color" | "onError"> & {
  href: string;
  look?: Look;
};

export function GlassLink({
  look = LOOKS.daylight,
  className = "",
  style,
  ...props
}: Props) {
  return (
    <LiquidGlass
      as="a"
      {...look.glass}
      shape="pill"
      className={`${styles.link} ${className}`}
      style={{ ...look.colors, ...style }}
      {...props}
    />
  );
}

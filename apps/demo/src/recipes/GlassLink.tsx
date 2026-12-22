import type { ComponentPropsWithoutRef } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassLink.module.css";

type Props = Omit<ComponentPropsWithoutRef<"a">, "color" | "onError"> & { href: string };

export function GlassLink({ className = "", ...props }: Props) {
  return (
    <LiquidGlass
      as="a"
      preset="frosted"
      transmission={0.5}
      shape="pill"
      className={`${styles.link} ${className}`}
      {...props}
    />
  );
}
